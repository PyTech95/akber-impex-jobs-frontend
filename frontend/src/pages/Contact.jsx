import { AtSign, Clock, Mail, MapPin, MessageCircle, Phone, Send } from 'lucide-react';
import { useI18n, usePageMeta } from '../i18n/index.jsx';
import { useSite } from '../lib/site.jsx';
import { safeUrl } from '../lib/extras.js';
import { MessageForm } from '../components/forms.jsx';
import { PageHead } from '../components/ui.jsx';

/** Contact details from the admin panel. Empty fields are simply not shown. */
export function ContactDetails() {
  const { t, tr } = useI18n();
  const { settings } = useSite();
  const digits = (value) => (value || '').replace(/[^\d+]/g, '');
  const telegram = (settings.telegram || '').replace(/^@/, '').replace(/^https?:\/\/t\.me\//, '');
  const socials = [
    ['VK', settings.social_vk],
    ['MAX', settings.social_max],
    [t('footer.dzen'), settings.social_dzen],
    ['TenChat', settings.social_tenchat],
  ].filter(([, url]) => safeUrl(url));

  const items = [
    tr(settings, 'address') && [MapPin, t('contact.address'), tr(settings, 'address')],
    settings.phone && [
      Phone,
      // "Phone · Marketing manager" when the admin panel says who answers the number.
      [t('contact.phone'), tr(settings, 'phone_label')].filter(Boolean).join(' · '),
      <a href={`tel:${digits(settings.phone)}`}>{settings.phone}</a>,
    ],
    settings.email && [Mail, t('contact.email'), <a href={`mailto:${settings.email}`}>{settings.email}</a>],
    settings.whatsapp && [
      MessageCircle,
      'WhatsApp',
      <a href={`https://wa.me/${digits(settings.whatsapp).replace('+', '')}`} target="_blank" rel="noreferrer">{settings.whatsapp}</a>,
    ],
    telegram && [Send, 'Telegram', <a href={`https://t.me/${telegram}`} target="_blank" rel="noreferrer">@{telegram}</a>],
    tr(settings, 'hours') && [Clock, t('contact.hours'), tr(settings, 'hours')],
    socials.length && [
      AtSign,
      t('footer.follow'),
      <span className="contact-list__links">
        {socials.map(([name, url]) => (
          <a key={name} href={url} target="_blank" rel="noreferrer">{name}</a>
        ))}
      </span>,
    ],
  ].filter(Boolean);

  return (
    <ul className="plain contact-list">
      {items.map(([Icon, label, value]) => (
        <li key={label}>
          <span className="contact-list__icon"><Icon /></span>
          <span>
            <small>{label}</small>
            <b>{value}</b>
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function Contact() {
  const { t } = useI18n();
  usePageMeta(t('contact.title'), t('contact.lead'));
  return (
    <>
      <PageHead eyebrow={t('nav.contact')} title={t('contact.title')} lead={t('contact.lead')} />
      <section className="section">
        <div className="container split">
          <div>
            <h2 className="h3">{t('contact.details')}</h2>
            <ContactDetails />
          </div>
          <div className="panel">
            <MessageForm type="contact" />
          </div>
        </div>
      </section>
    </>
  );
}
