const NAME_WORD = /^\p{L}[\p{L}\p{M}'’-]*$/u;

export function getAccountLabel(user, profile) {
  const emailName = user?.email?.split('@')[0]?.toLowerCase();
  const metadata = user?.user_metadata;
  const profileName = typeof profile?.display_name === 'string' ? profile.display_name.trim() : '';
  // The profile trigger can populate display_name from the email local part.
  const chosenProfileName = profileName.toLowerCase() === emailName ? '' : profileName;
  const candidates = [chosenProfileName, metadata?.given_name, metadata?.first_name, metadata?.full_name, metadata?.name];

  for (const candidate of candidates) {
    if (typeof candidate !== 'string' || candidate.includes('@')) continue;
    const first = candidate.trim().split(/\s+/)[0];
    if (NAME_WORD.test(first) && !/^(account|player)$/i.test(first)) return first;
  }
  return 'Account';
}
