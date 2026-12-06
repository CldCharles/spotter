import type { ReactNode } from 'react';
import { PageHeader } from '../components/PageHeader';

// Privacy notice, shown before sign-up and reachable from the account page.

export function PrivacyPage() {
  return (
    <>
      <PageHeader title="Confidentialité" back="/" />
      <div className="space-y-5 text-[15px] leading-relaxed">
        <Section title="Qui gère tes données">
          Spotter est une application personnelle, ouverte sur invitation. Son propriétaire en est le seul
          responsable ; il est joignable via <a className="text-accent underline" href="https://joglapv.com">joglapv.com</a>.
        </Section>
        <Section title="Ce qui est enregistré">
          <ul className="list-disc space-y-1 pl-5">
            <li>Ton identifiant et, si tu en as un, ton mot de passe, gardé uniquement sous forme d’empreinte illisible.</li>
            <li>Si tu te connectes avec Google : l’identifiant que Google donne à ton compte et ton adresse e-mail.</li>
            <li>Tes programmes et tes séances : exercices, charges, répétitions, dates.</li>
            <li>Si tu les saisis : taille, date de naissance, poids, masse grasse, tour de taille.</li>
          </ul>
        </Section>
        <Section title="Signalements et idées">
          Quand tu signales un bug ou proposes une idée, Spotter enregistre ton texte et un contexte technique
          affiché avant l’envoi : l’écran d’où tu viens, la version de l’app et ton appareil (navigateur et
          système). Le propriétaire les lit ; pour les trier, il les fait analyser par Claude, l’assistant
          d’Anthropic, depuis son propre ordinateur. Ils sont gardés tant que ton compte existe et supprimés avec lui.
        </Section>
        <Section title="Connexion avec Google">
          Si tu choisis « Continuer avec Google », Google te demande de choisir ton compte puis transmet à Spotter
          seulement un identifiant de compte et ton adresse e-mail : ni tes contacts, ni tes fichiers, ni rien
          d’autre. Spotter ne transmet rien à Google sur ton entraînement. Délier ton compte Google (Mon compte)
          ou supprimer ton compte efface ces deux informations. Le traitement par Google relève de sa propre
          politique de confidentialité.
        </Section>
        <Section title="Pourquoi">
          Uniquement pour faire fonctionner ton carnet d’entraînement. Pas de publicité, pas de revente, pas de
          partage avec d’autres utilisateurs ni avec des tiers, pas d’outil de suivi ou de mesure d’audience.
        </Section>
        <Section title="Où et combien de temps">
          Les données sont hébergées chez Amazon Web Services (Amazon Lightsail) à Stockholm, en Suède. Elles sont
          gardées tant que ton compte existe. Les sauvegardes de la base sont conservées 14 jours au plus.
        </Section>
        <Section title="Sur ton téléphone">
          Pour fonctionner sans réseau à la salle, l’app garde sur ton téléphone ta séance en cours, les séances
          pas encore envoyées, une copie de tes programmes et ton identifiant (avec l’adresse de ton compte Google s’il est relié). La déconnexion efface la copie des
          programmes et l’identifiant ; les séances pas encore envoyées restent, pour partir à ta prochaine
          connexion. La suppression du compte efface tout.
        </Section>
        <Section title="Cookies et adresse IP">
          Un seul cookie, indispensable : celui de ta session de connexion. Il n’est lisible que par ce site. Pendant
          une connexion avec Google, un second cookie technique de 10 minutes au plus vérifie que c’est bien ce
          navigateur qui revient de Google. Ton
          adresse IP est gardée en mémoire 15 minutes au plus pour limiter les tentatives de connexion ; elle n’est
          pas enregistrée dans un journal.
        </Section>
        <Section title="Tes droits">
          Tu peux consulter et corriger tes données dans l’app à tout moment. « Mon compte → Supprimer mon compte »
          efface immédiatement ton compte et toutes tes données, sur le serveur et sur ce téléphone (les
          sauvegardes disparaissent sous 14 jours). Pour
          toute autre demande, contacte le propriétaire.
        </Section>
      </div>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="font-semibold">{title}</h2>
      <div className="text-muted">{children}</div>
    </section>
  );
}
