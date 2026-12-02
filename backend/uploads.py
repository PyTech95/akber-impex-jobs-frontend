"""Validate bounded uploads; no submitted file is ever executed or publicly served."""
from io import BytesIO
import re
import unicodedata
import warnings
from zipfile import BadZipFile, ZipFile
from xml.etree import ElementTree
from urllib.parse import urlsplit

from PIL import Image, UnidentifiedImageError, ImageOps
from pypdf import PdfReader
from pypdf.generic import ArrayObject, DictionaryObject, IndirectObject

from .security import APIError

MIB = 1024 * 1024
Image.MAX_IMAGE_PIXELS = 12_000_000


def safe_filename(name, default):
    name = unicodedata.normalize("NFKC", (name or default).replace("\\", "/").rsplit("/", 1)[-1])
    name = "".join(c for c in name if not unicodedata.category(c).startswith("C"))
    name = re.sub(r'[<>:"|?*]', "_", name).strip(" .")[:150]
    return name or default


def validate_upload(kind, filename, content):
    if kind not in {"resume", "photo"}:
        raise APIError(422, "invalid_file_kind", "Choose a résumé or a profile photo.")
    maximum = (8 if kind == "resume" else 2) * MIB
    if not content or len(content) > maximum:
        raise APIError(413, "file_too_large", "Résumé limit is 8 MB; photo limit is 2 MB.")
    name = safe_filename(filename, "resume.pdf" if kind == "resume" else "profile.jpg")
    extension = name.rsplit(".", 1)[-1].lower()
    if kind == "photo":
        if extension not in {"jpg", "jpeg", "png"}:
            raise APIError(422, "invalid_photo", "Upload a JPEG or PNG image.")
        try:
            with warnings.catch_warnings():
                warnings.simplefilter("error", Image.DecompressionBombWarning)
                with Image.open(BytesIO(content)) as im:
                    if im.format not in {"JPEG", "PNG"}:
                        raise ValueError("Image type mismatch")
                    im.verify()
                with Image.open(BytesIO(content)) as source:
                    source = ImageOps.exif_transpose(source)
                    source.thumbnail((1600, 1600))
                    if source.mode in ("RGBA", "LA") or "transparency" in source.info:
                        rgba = source.convert("RGBA")
                        clean = Image.new("RGB", rgba.size, "white")
                        clean.paste(rgba, mask=rgba.getchannel("A"))
                    else:
                        clean = source.convert("RGB")
                    out = BytesIO()
                    clean.save(out, format="JPEG", quality=88, optimize=True)
                    return safe_filename(name.rsplit(".", 1)[0] + ".jpg", "profile.jpg"), "image/jpeg", out.getvalue()
        except (ValueError, OSError, UnidentifiedImageError, Image.DecompressionBombError, Image.DecompressionBombWarning):
            raise APIError(422, "invalid_photo", "The photo is invalid or exceeds the pixel limit.") from None
    if extension == "pdf":
        if not content.startswith(b"%PDF-") or b"%%EOF" not in content[-4096:]:
            raise APIError(422, "invalid_resume", "The PDF file is invalid.")
        try:
            reader = PdfReader(BytesIO(content), strict=False)
            if reader.is_encrypted or not 1 <= len(reader.pages) <= 500:
                raise ValueError("Encrypted or excessive pages")
            if reader.trailer["/Root"].get("/Type") != "/Catalog":
                raise ValueError("Missing PDF catalog")
            forbidden_keys = {"/JavaScript", "/JS", "/OpenAction", "/AA", "/EmbeddedFiles", "/EmbeddedFile", "/RichMedia", "/XFA"}
            forbidden_actions = {"/JavaScript", "/Launch", "/SubmitForm", "/ImportData", "/GoToR", "/GoToE", "/Rendition"}
            stack, seen, examined = [(reader.trailer, 0)], set(), 0
            while stack:
                node, depth = stack.pop()
                examined += 1
                if examined > 30000 or depth > 75:
                    raise ValueError("Complex PDF")
                if isinstance(node, IndirectObject):
                    key = (node.idnum, node.generation)
                    if key in seen:
                        continue
                    seen.add(key)
                    node = node.get_object()
                if isinstance(node, DictionaryObject):
                    if forbidden_keys.intersection(node.keys()) or node.get("/S") in forbidden_actions or node.get("/Type") == "/EmbeddedFile":
                        raise APIError(422, "unsafe_document", "Upload a résumé without scripts, automatic actions, or embedded attachments.")
                    stack.extend((value, depth + 1) for value in node.values())
                elif isinstance(node, ArrayObject):
                    stack.extend((value, depth + 1) for value in node)
        except APIError:
            raise
        except Exception:
            raise APIError(422, "invalid_resume", "The PDF is invalid, encrypted, or exceeds the document complexity limit.") from None
        return name, "application/pdf", content
    if extension == "docx":
        try:
            with ZipFile(BytesIO(content)) as archive:
                entries = archive.infolist()
                names = {entry.filename for entry in entries}
                if len(entries) > 500 or sum(e.file_size for e in entries) > 32 * MIB:
                    raise ValueError("Archive too large")
                if "[Content_Types].xml" not in names or "word/document.xml" not in names:
                    raise ValueError("Not a DOCX")
                for entry in entries:
                    path = entry.filename.casefold()
                    if entry.flag_bits & 1 or path.startswith(("/", "\\")) or ".." in path.replace("\\", "/").split("/"):
                        raise ValueError("Unsafe archive")
                    if any(part in path for part in ("vbaproject", "activex", "embeddings/", ".exe", ".dll")):
                        raise ValueError("Embedded executable")
                    if entry.file_size > 8 * MIB or (entry.compress_size and entry.file_size / entry.compress_size > 200):
                        raise ValueError("Compression limit")
                    if path.endswith((".xml", ".rels")):
                        xml_content = archive.read(entry)
                        if b"<!doctype" in xml_content.lower() or b"<!entity" in xml_content.lower():
                            raise ValueError("Unsafe XML")
                        xml_root = ElementTree.fromstring(xml_content)
                        for element in xml_root.iter():
                            local_name = element.tag.rsplit("}", 1)[-1]
                            if local_name in {"altChunk", "oleObject", "object", "control"}:
                                raise ValueError("Embedded content")
                            content_type = element.get("ContentType", "").casefold()
                            relation_type = element.get("Type", "").casefold()
                            if any(marker in content_type for marker in ("macroenabled", "vba", "oleobject")):
                                raise ValueError("Macro-enabled content")
                            if local_name == "Relationship" and any(marker in relation_type for marker in ("vbaproject", "oleobject", "/package", "attachedtemplate", "afchunk", "activex")):
                                raise ValueError("Active document relationship")
                            if local_name == "Relationship" and element.get("TargetMode", "").casefold() == "external":
                                relation_type = element.get("Type", "")
                                destination = urlsplit(element.get("Target", ""))
                                if not relation_type.endswith("/hyperlink") or destination.scheme.lower() not in {"https", "http", "mailto"}:
                                    raise ValueError("Externally loaded document content")
                xml = archive.read("word/document.xml")
                if b"<!doctype" in xml.lower() or b"<!entity" in xml.lower():
                    raise ValueError("Unsafe XML")
                root = ElementTree.fromstring(xml)
                if root.tag != "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}document":
                    raise ValueError("Not a Word document")
            return name, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", content
        except (ValueError, BadZipFile, KeyError, OSError, ElementTree.ParseError, RuntimeError):
            raise APIError(422, "invalid_resume", "The DOCX file is invalid or contains unsupported embedded content.") from None
    raise APIError(422, "invalid_resume", "Upload a PDF or DOCX résumé.")
