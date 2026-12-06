// Provisional display catalog only. Server entitlements remain authoritative.
export const PLANS = Object.freeze([
  {
    "id": "free",
    "name": "Free",
    "monthly": 0,
    "annual": null,
    "quota": 3
  },
  {
    "id": "founder",
    "name": "Badge Founder",
    "monthly": 5,
    "annual": null,
    "quota": 50
  },
  {
    "id": "creator",
    "name": "Creator",
    "monthly": 9,
    "annual": 90,
    "quota": 100
  },
  {
    "id": "premium",
    "name": "Premium",
    "monthly": 19,
    "annual": 190,
    "quota": 200
  }
].map(Object.freeze));

// Only explicit personal quota exhaustion can trigger plan-specific marketing.
export function quotaOffer({authStatus, message = "", quota = null, founderAvailable = null} = {}) {
  const guest = authStatus === "guest";
  const authenticated = authStatus === "authed";
  if (!guest && !authenticated) return null;
  const legacyGuest = guest && /^(?:Guest generation limit reached\b|Your free guest session is over\b)/i.test(String(message));
  const monthly = quota?.kind === "personal-monthly-quota" && quota.exhausted === true;
  if (!legacyGuest && !monthly) return null;
  const plan = guest ? "free" : quota?.plan;
  if (!PLANS.some(p=>p.id===plan)) return {target:null,text:"Your allowance is reached. Review the available plans.",label:"View plans"};
  if (plan === "premium") return {target:null,text:"You have reached the highest plan. Check your next monthly reset; existing games remain playable.",label:null};
  const next = plan === "free" ? (founderAvailable === false ? "creator" : "founder") : plan === "founder" ? "creator" : "premium";
  const offer = PLANS.find(p=>p.id===next);
  const text = (guest ? "Create an account to explore more creation options. " : "") +
    `${offer.name}: planned ${offer.quota} creations/month for €${offer.monthly}/month${next==="founder"?" at the lifetime rate, subject to limited seat availability":""}.` +
    (plan==="founder"?" Review the effect on your lifetime Founder price before changing plans.":"");
  return {target:next,text,label:guest?(next==="founder"?"Explore Founder registration":"Explore Creator registration"):`Explore ${offer.name}`};
}

// Browser-side prototype checks are not a security boundary for future uploads.
export function attachmentIssue(file, current = []) {
  const types = { jpg:["image/jpeg"], jpeg:["image/jpeg"], png:["image/png"], webp:["image/webp"], mp3:["audio/mpeg","audio/mp3"], wav:["audio/wav","audio/x-wav","audio/wave","audio/vnd.wave"], pdf:["application/pdf"], txt:["text/plain"] };
  const ext = String(file?.name||"").split(".").pop().toLowerCase();
  if (!Object.hasOwn(types,ext) || (file.type && !types[ext].includes(file.type))) return "Unsupported file type.";
  if (!Number.isSafeInteger(file.size) || file.size<=0 || file.size>10*1024*1024) return "Each file must be between 1 byte and 10 MiB.";
  if (current.length>=3) return "This prototype accepts up to three files.";
  if (current.reduce((sum,f)=>sum+f.size,0)+file.size>20*1024*1024) return "Combined files must not exceed 20 MiB.";
  return null;
}
