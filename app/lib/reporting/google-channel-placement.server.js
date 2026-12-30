// Callers supply one verified placement per distinct campaign/channel identity.
// A tie matters only at the closest available level.
export function selectGoogleChannel(source, candidates) {
  let best = null, bestRank = Infinity, tied = false;
  for (const candidate of candidates ?? []) {
    const sameCampaign = candidate.campaignType === source.campaignType
      && candidate.campaignId === source.campaignId;
    if (sameCampaign && candidate.channelType === source.channelType
      && candidate.channelId === source.channelId) return candidate;
    const rank = sameCampaign ? 1 : 2;
    if (rank < bestRank) {
      best = candidate;
      bestRank = rank;
      tied = false;
    } else if (rank === bestRank) {
      tied = true;
    }
  }
  return tied ? null : best;
}
