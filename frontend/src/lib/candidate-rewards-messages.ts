/** Candidate rewards band — EN + PL (other locales fall back via i18n merge). */
export const CANDIDATE_REWARDS_MESSAGES_EN = {
  eyebrow: "Earn on outcomes",
  headline: "We pay you for landing your ideal job — when it's verified",
  lead:
    "Bonuses reward hires, referrals, and calendar wins — not spray-and-pray applications. Employer pays a placement success fee; you keep a defined share after TWIN verifies the hire.",
  colTrigger: "Trigger",
  colReward: "Reward",
  colTiming: "When paid",
  placementTitle: "Placement success bonus",
  placementTrigger:
    "Hired through a TWIN-tracked application and placement reaches verified status (machine-assisted checks — not email ping-pong)",
  placementReward:
    "{pct}% of your first monthly gross salary as cash — employer pays {feePct}% of monthly salary; half of that fee returns to you",
  placementTiming: "After placement verified + payout rules in Terms (typically within 30 business days)",
  referralTitle: "Refer a friend",
  referralTrigger:
    "Friend registers with your link, verifies email, completes profile and GDPR consent; cash unlocks on their first paid subscription",
  referralReward:
    "{firstPay} on first subscription payment · {retained} after 3 paid months · {hired} if they get hired via TWIN",
  referralTiming: "Tracked in dashboard; manual cash-out in demo (see Terms)",
  foundingTitle: "Founding 1,000",
  foundingTrigger: "Join before public launch cap fills — verified candidate account",
  foundingReward: "Founding-tier pricing locked (incl. free Premium window per launch terms)",
  foundingTiming: "At account activation — no placement required",
  interviewTitle: "Interview on your calendar",
  interviewTrigger:
    "Recruiter-confirmed interview slot lands on your connected calendar (Google today; Outlook/ICS next)",
  interviewReward:
    "{amount} per confirmed slot — max {max} per calendar quarter (demo program)",
  interviewTiming: "After slot verified · caps reset quarterly",
  mechanicsNote:
    "Economics mirror our investor model: default employer fee 50% of monthly salary → 25% net to you. LinkedIn share program may increase your share on eligible hires.",
  disclaimer:
    "Demo program terms — not guaranteed income. Payouts require fraud checks, identity match, and active Terms. Not available where prohibited.",
  fraudLine:
    "One account per person; self-referrals and synthetic signups void rewards.",
  ctaReferrals: "Your referral dashboard",
  ctaTerms: "Terms",
  ctaPrivacy: "Privacy",
  ctaFounding: "Founding 1,000",
  ctaRegister: "Create free account",
} as const;

export const CANDIDATE_REWARDS_MESSAGES_PL = {
  eyebrow: "Program pilotażowy",
  headline: "Nagrody za zatrudnienie i polecenia",
  lead:
    "Program przewiduje nagrody za potwierdzone zatrudnienie, skuteczne polecenie osoby lub umówioną rozmowę. Sprawdź warunki dla każdego rodzaju nagrody.",
  colTrigger: "Warunek",
  colReward: "Nagroda",
  colTiming: "Wypłata",
  placementTitle: "Nagroda za zatrudnienie",
  placementTrigger:
    "Podejmujesz pracę po zgłoszeniu przez TWIN, a zatrudnienie zostaje potwierdzone zgodnie z zasadami programu.",
  placementReward:
    "{pct}% pierwszego miesięcznego wynagrodzenia brutto. To połowa opłaty pracodawcy, która wynosi {feePct}% miesięcznej pensji.",
  placementTiming: "Po potwierdzeniu zatrudnienia, zwykle do 30 dni roboczych. Szczegóły określa Regulamin.",
  referralTitle: "Poleć znajomego",
  referralTrigger:
    "Polecona osoba rejestruje się przez Twój link, potwierdza adres e-mail, uzupełnia profil i wyraża wymaganą zgodę. Pierwszą nagrodę można otrzymać po opłaceniu subskrypcji.",
  referralReward:
    "{firstPay} po pierwszej płatności, {retained} po trzech opłaconych miesiącach i {hired} po zatrudnieniu przez TWIN.",
  referralTiming: "Status sprawdzisz w panelu poleceń. W pilotażu wypłaty są obsługiwane ręcznie.",
  foundingTitle: "Pierwsze 1000 osób",
  foundingTrigger: "Zweryfikowane konto kandydata i zapis przed wyczerpaniem limitu miejsc.",
  foundingReward: "Ceny dla uczestników wczesnego dostępu i okres bezpłatnego korzystania z Premium zgodnie z warunkami programu.",
  foundingTiming: "Przy aktywacji konta.",
  interviewTitle: "Rozmowa w kalendarzu",
  interviewTrigger:
    "Rekruter potwierdza termin rozmowy, a spotkanie pojawia się w podłączonym kalendarzu.",
  interviewReward:
    "{amount} za potwierdzony termin, maksymalnie {max} na kwartał w pilotażu.",
  interviewTiming: "Po potwierdzeniu terminu. Limit odnawia się co kwartał.",
  mechanicsNote:
    "W podstawowym wariancie opłata pracodawcy wynosi połowę pierwszej miesięcznej pensji brutto. Druga połowa tej opłaty pozostaje w TWIN. Warunki programu LinkedIn mogą przewidywać wyższy udział kandydata.",
  disclaimer:
    "Program ma charakter pilotażowy. Wypłata zależy od spełnienia warunków Regulaminu oraz weryfikacji tożsamości i kwalifikacji do nagrody. Obowiązują ograniczenia terytorialne.",
  fraudLine: "Każda osoba może mieć jedno konto. Nagrody nie przysługują za polecenie siebie ani za sztuczne rejestracje.",
  ctaReferrals: "Panel poleceń",
  ctaTerms: "Regulamin",
  ctaPrivacy: "Polityka prywatności",
  ctaFounding: "Pierwsze 1000 osób",
  ctaRegister: "Załóż darmowe konto",
} as const;
