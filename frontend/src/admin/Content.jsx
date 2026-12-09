import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import { api, fileUrl } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useSite } from '../lib/site.jsx';
import { Field } from '../components/ui.jsx';
import { PasswordForm } from '../pages/Account.jsx';
import { Bilingual, PageHead, useAdmin } from './ui.jsx';

/** Editable list of bilingual items (visa steps, FAQ). */
function Repeater({ items, onChange, blank, addLabel, render }) {
  function update(index, value) {
    onChange(items.map((item, i) => (i === index ? value : item)));
  }
  function move(index, delta) {
    const next = [...items];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  }
  return (
    <div>
      {items.map((item, index) => (
        <div className="repeat-item" key={index}>
          <div className="repeat-item__head">
            <span>{String(index + 1).padStart(2, '0')}</span>
            <span className="row" style={{ gap: 6 }}>
              <button type="button" className="icon-btn" disabled={index === 0} onClick={() => move(index, -1)} aria-label="Move up"><ArrowUp /></button>
              <button type="button" className="icon-btn" disabled={index === items.length - 1} onClick={() => move(index, 1)} aria-label="Move down"><ArrowDown /></button>
              <button type="button" className="icon-btn icon-btn--danger" onClick={() => onChange(items.filter((_, i) => i !== index))} aria-label="Remove"><Trash2 /></button>
            </span>
          </div>
          <div className="adm-form">{render(item, (value) => update(index, value))}</div>
        </div>
      ))}
      <p style={{ marginTop: 14 }}>
        <button type="button" className="btn btn--sm btn--outline" onClick={() => onChange([...items, { ...blank }])}><Plus />{addLabel}</button>
      </p>
    </div>
  );
}

/** Texts and contact details shown on the public website. */
export function Content() {
  const { t } = useI18n();
  const { notify, fail } = useAdmin();
  const { reload: reloadSite } = useSite();
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const heroRef = useRef(null);

  useEffect(() => {
    api.get('/api/admin/settings').then(setForm).catch(fail);
  }, [fail]);

  if (!form) return <div className="loading">{t('common.loading')}</div>;
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const { hero_image_id: _hero, ...payload } = form;
      const saved = await api.put('/api/admin/settings', payload);
      setForm(saved);
      notify(t('common.saved'));
      reloadSite();
    } catch (error) {
      fail(error);
    }
    setBusy(false);
  }

  async function uploadHero(file) {
    if (!file) return;
    try {
      const saved = await api.upload('/api/admin/settings/hero-image', { file });
      setForm((f) => ({ ...f, hero_image_id: saved.hero_image_id }));
      notify(t('common.saved'));
      reloadSite();
    } catch (error) {
      fail(error);
    }
    if (heroRef.current) heroRef.current.value = '';
  }

  async function removeHero() {
    try {
      await api.del('/api/admin/settings/hero-image');
      setForm((f) => ({ ...f, hero_image_id: '' }));
      reloadSite();
    } catch (error) {
      fail(error);
    }
  }

  return (
    <form onSubmit={save}>
      <PageHead title={t('admin.nav.content')} text={t('admin.content.lead')}>
        <button className="btn btn--primary" type="submit" disabled={busy}><Save />{busy ? t('common.loading') : t('common.save')}</button>
      </PageHead>

      <div className="stack">
        <div className="adm-card">
          <div className="adm-card__head"><h2>{t('admin.content.contacts')}</h2></div>
          <div className="adm-card__body adm-form">
            <div className="cols">
              <Field label={t('contact.phone')}><input value={form.phone || ''} onChange={set('phone')} maxLength={60} /></Field>
              <Field label={t('contact.email')}><input type="email" value={form.email || ''} onChange={set('email')} maxLength={160} /></Field>
            </div>
            <div className="cols">
              <Field label="WhatsApp" hint={t('admin.content.whatsapp_hint')}><input value={form.whatsapp || ''} onChange={set('whatsapp')} maxLength={60} /></Field>
              <Field label="Telegram" hint={t('admin.content.telegram_hint')}><input value={form.telegram || ''} onChange={set('telegram')} maxLength={80} /></Field>
            </div>
            <Bilingual label={t('admin.content.phone_label')} field="phone_label" value={form} onChange={setForm} />
            <p className="small muted">{t('admin.content.phone_label_hint')}</p>
            <Bilingual label={t('contact.address')} field="address" value={form} onChange={setForm} />
            <Bilingual label={t('contact.hours')} field="hours" value={form} onChange={setForm} />
            <p className="small muted">{t('admin.content.contacts_hint')}</p>
          </div>
        </div>

        <div className="adm-card">
          <div className="adm-card__head"><h2>{t('admin.content.about')}</h2></div>
          <div className="adm-card__body adm-form">
            <Bilingual label={t('admin.content.about_text')} field="about" value={form} onChange={setForm} textarea rows={7} />
          </div>
        </div>

        <div className="adm-card">
          <div className="adm-card__head"><h2>{t('admin.content.hero')}</h2></div>
          <div className="adm-card__body adm-form">
            <div className="row" style={{ gap: 18, alignItems: 'flex-start' }}>
              {form.hero_image_id ? (
                <img src={fileUrl(form.hero_image_id)} alt="" style={{ width: 200, height: 130, objectFit: 'cover', borderRadius: 12 }} />
              ) : null}
              <div style={{ flex: 1, minWidth: 220 }} className="stack">
                <Field label={t('admin.content.hero_upload')} hint={t('admin.content.hero_hint')}>
                  <input ref={heroRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => uploadHero(e.target.files?.[0])} />
                </Field>
                {form.hero_image_id ? (
                  <button type="button" className="btn btn--sm btn--danger" onClick={removeHero}><Trash2 />{t('admin.content.hero_remove')}</button>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        <div className="adm-card">
          <div className="adm-card__head"><h2>{t('admin.content.figures')}</h2></div>
          <div className="adm-card__body">
            <p className="small muted" style={{ marginBottom: 14 }}>{t('admin.content.figures_hint')}</p>
            <Repeater
              items={form.figures || []}
              onChange={(figures) => setForm((f) => ({ ...f, figures }))}
              blank={{ value: '', label_ru: '', label_en: '' }}
              addLabel={t('admin.content.add_figure')}
              render={(item, update) => (
                <div className="cols cols--3">
                  <Field label={t('admin.content.figure_value')}>
                    <input value={item.value || ''} onChange={(e) => update({ ...item, value: e.target.value })} maxLength={20} placeholder="12" />
                  </Field>
                  <Field label={`${t('admin.content.figure_label')} · RU`}>
                    <input value={item.label_ru || ''} onChange={(e) => update({ ...item, label_ru: e.target.value })} maxLength={120} />
                  </Field>
                  <Field label={`${t('admin.content.figure_label')} · EN`}>
                    <input value={item.label_en || ''} onChange={(e) => update({ ...item, label_en: e.target.value })} maxLength={120} />
                  </Field>
                </div>
              )}
            />
          </div>
        </div>

        <div className="adm-card">
          <div className="adm-card__head"><h2>{t('admin.content.ratings')}</h2></div>
          <div className="adm-card__body">
            <p className="small muted" style={{ marginBottom: 14 }}>{t('admin.content.ratings_hint')}</p>
            <Repeater
              items={form.ratings || []}
              onChange={(ratings) => setForm((f) => ({ ...f, ratings }))}
              blank={{ platform: '', rating: '', count: '', url: '' }}
              addLabel={t('admin.content.add_rating')}
              render={(item, update) => (
                <>
                  <div className="cols cols--3">
                    <Field label={t('admin.content.rating_platform')}>
                      <input value={item.platform || ''} onChange={(e) => update({ ...item, platform: e.target.value })} maxLength={40} placeholder="Яндекс Карты" />
                    </Field>
                    <Field label={t('admin.content.rating_value')}>
                      <input value={item.rating || ''} onChange={(e) => update({ ...item, rating: e.target.value })} maxLength={6} placeholder="4.9" inputMode="decimal" />
                    </Field>
                    <Field label={t('admin.content.rating_count')}>
                      <input value={item.count || ''} onChange={(e) => update({ ...item, count: e.target.value })} maxLength={12} placeholder="56" inputMode="numeric" />
                    </Field>
                  </div>
                  <Field label={t('admin.content.rating_url')}>
                    <input type="url" value={item.url || ''} onChange={(e) => update({ ...item, url: e.target.value })} maxLength={300} placeholder="https://" />
                  </Field>
                </>
              )}
            />
          </div>
        </div>

        <div className="adm-card">
          <div className="adm-card__head"><h2>{t('admin.content.guarantees')}</h2></div>
          <div className="adm-card__body">
            <p className="small muted" style={{ marginBottom: 14 }}>{t('admin.content.guarantees_hint')}</p>
            <Repeater
              items={form.guarantees || []}
              onChange={(guarantees) => setForm((f) => ({ ...f, guarantees }))}
              blank={{ title_ru: '', title_en: '', text_ru: '', text_en: '' }}
              addLabel={t('admin.content.add_guarantee')}
              render={(item, update) => (
                <>
                  <Bilingual label={t('admin.content.step_title')} field="title" value={item} onChange={update} />
                  <Bilingual label={t('admin.content.step_text')} field="text" value={item} onChange={update} textarea rows={2} />
                </>
              )}
            />
          </div>
        </div>

        <div className="adm-card">
          <div className="adm-card__head"><h2>{t('admin.content.video')}</h2></div>
          <div className="adm-card__body adm-form">
            <Field label={t('admin.content.video_url')} hint={t('admin.content.video_hint')}>
              <input type="url" value={form.video_url || ''} onChange={set('video_url')} maxLength={300} placeholder="https://rutube.ru/video/…" />
            </Field>
            <Bilingual label={t('admin.content.video_title')} field="video_title" value={form} onChange={setForm} />
          </div>
        </div>

        <div className="adm-card">
          <div className="adm-card__head"><h2>{t('admin.content.socials')}</h2></div>
          <div className="adm-card__body adm-form">
            <div className="cols">
              <Field label="VK"><input type="url" value={form.social_vk || ''} onChange={set('social_vk')} maxLength={200} placeholder="https://vk.com/…" /></Field>
              <Field label="MAX"><input type="url" value={form.social_max || ''} onChange={set('social_max')} maxLength={200} placeholder="https://max.ru/…" /></Field>
            </div>
            <div className="cols">
              <Field label={t('footer.dzen')}><input type="url" value={form.social_dzen || ''} onChange={set('social_dzen')} maxLength={200} placeholder="https://dzen.ru/…" /></Field>
              <Field label="TenChat"><input type="url" value={form.social_tenchat || ''} onChange={set('social_tenchat')} maxLength={200} placeholder="https://tenchat.ru/…" /></Field>
            </div>
            <p className="small muted">{t('admin.content.socials_hint')}</p>
          </div>
        </div>

        <div className="adm-card">
          <div className="adm-card__head"><h2>{t('admin.content.visa')}</h2></div>
          <div className="adm-card__body">
            <Repeater
              items={form.visa_steps || []}
              onChange={(visa_steps) => setForm((f) => ({ ...f, visa_steps }))}
              blank={{ title_ru: '', title_en: '', text_ru: '', text_en: '' }}
              addLabel={t('admin.content.add_step')}
              render={(item, update) => (
                <>
                  <Bilingual label={t('admin.content.step_title')} field="title" value={item} onChange={update} />
                  <Bilingual label={t('admin.content.step_text')} field="text" value={item} onChange={update} textarea rows={2} />
                </>
              )}
            />
          </div>
        </div>

        <div className="adm-card">
          <div className="adm-card__head"><h2>{t('admin.content.faq')}</h2></div>
          <div className="adm-card__body">
            <Repeater
              items={form.faqs || []}
              onChange={(faqs) => setForm((f) => ({ ...f, faqs }))}
              blank={{ q_ru: '', q_en: '', a_ru: '', a_en: '' }}
              addLabel={t('admin.content.add_faq')}
              render={(item, update) => (
                <>
                  <Bilingual label={t('admin.content.question')} field="q" value={item} onChange={update} />
                  <Bilingual label={t('admin.content.answer')} field="a" value={item} onChange={update} textarea rows={2} />
                </>
              )}
            />
          </div>
        </div>

        <p>
          <button className="btn btn--primary" type="submit" disabled={busy}><Save />{busy ? t('common.loading') : t('common.save')}</button>
        </p>
      </div>
    </form>
  );
}

export function AdminSettings() {
  const { t } = useI18n();
  const { user } = useAuth();
  return (
    <>
      <PageHead title={t('admin.nav.settings')} text={t('admin.settings.lead')} />
      <div className="stack">
        <div className="adm-card">
          <div className="adm-card__head"><h2>{t('admin.settings.account')}</h2></div>
          <div className="adm-card__body">
            <p>{t('admin.settings.signed_in')}: <b>{user.email}</b></p>
          </div>
        </div>
        <div className="adm-card">
          <div className="adm-card__head"><h2>{t('account.password_title')}</h2></div>
          <div className="adm-card__body">
            <PasswordForm />
          </div>
        </div>
      </div>
    </>
  );
}
