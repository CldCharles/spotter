import { PageHeader } from '../components/PageHeader';
import { useI18n } from '../i18n/LanguageContext';

// Privacy notice, shown before sign-up and reachable from the account page.

const SITE = 'joglapv.com';

export function PrivacyPage() {
  const { t } = useI18n();
  return (
    <>
      <PageHeader title={t.privacy.title} back="/" />
      <div className="space-y-5 text-[15px] leading-relaxed">
        {t.privacy.sections.map(section => (
          <section key={section.title} className="space-y-2">
            <h2 className="font-semibold">{section.title}</h2>
            <div className="text-muted">
              {typeof section.body === 'string'
                ? <WithSiteLink text={section.body} />
                : <ul className="list-disc space-y-1 pl-5">{section.body.map(item => <li key={item}>{item}</li>)}</ul>}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}

/** The owner's site, named in the text, as a link. */
function WithSiteLink({ text }: { text: string }) {
  const at = text.indexOf(SITE);
  if (at === -1) return <>{text}</>;
  return <>{text.slice(0, at)}<a className="text-accent underline" href={`https://${SITE}`}>{SITE}</a>{text.slice(at + SITE.length)}</>;
}
