// Riot's developer policies ask every product that uses League of Legends names or art (here, the
// champion names and Data Dragon icons) to show this notice where players can see it.

export const RIOT_NOTICE =
  "DraftGraph isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.";

export function LegalNote() {
  return (
    <p className="legal-note">
      {RIOT_NOTICE} Match statistics come from GRID esports data provided for the Cloud9 x JetBrains hackathon.
    </p>
  );
}
