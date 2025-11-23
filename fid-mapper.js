
// FID to Date Mapping (Approximation)
// Based on public Farcaster growth data
const FID_MILESTONES = [
  { fid: 1, date: '2021-01-01' },
  { fid: 1000, date: '2022-01-01' },
  { fid: 10000, date: '2023-10-11' }, // Permissionless migration
  { fid: 20000, date: '2023-12-01' },
  { fid: 100000, date: '2024-02-05' },
  { fid: 200000, date: '2024-02-20' },
  { fid: 300000, date: '2024-03-15' },
  { fid: 400000, date: '2024-04-01' },
  { fid: 455470, date: '2024-04-06' }, // From user screenshot
  { fid: 500000, date: '2024-05-15' },
  { fid: 600000, date: '2024-07-01' },
  { fid: 700000, date: '2024-10-01' },
  { fid: 800000, date: '2025-01-01' },
  { fid: 900000, date: '2025-06-01' }
];

function getJoinDate(fid) {
  // Find the range this FID falls into
  for (let i = 0; i < FID_MILESTONES.length - 1; i++) {
    const start = FID_MILESTONES[i];
    const end = FID_MILESTONES[i + 1];

    if (fid >= start.fid && fid <= end.fid) {
      // Interpolate
      const totalFidsInRange = end.fid - start.fid;
      const fidProgress = fid - start.fid;
      const percentage = fidProgress / totalFidsInRange;

      const startDate = new Date(start.date).getTime();
      const endDate = new Date(end.date).getTime();
      const timeDiff = endDate - startDate;

      const estimatedTime = startDate + (timeDiff * percentage);
      return new Date(estimatedTime);
    }
  }

  // If larger than last milestone, extrapolate
  const last = FID_MILESTONES[FID_MILESTONES.length - 1];
  if (fid > last.fid) {
    // Assume 1000 users per day growth (conservative for 2025)
    const daysSinceLast = (fid - last.fid) / 1000;
    const lastDate = new Date(last.date).getTime();
    return new Date(lastDate + daysSinceLast * 86400000);
  }

  return new Date('2024-01-01'); // Fallback
}

function formatDate(date) {
  const options = { year: 'numeric', month: 'long', day: 'numeric' };
  return date.toLocaleDateString('en-US', options);
}

function getRelativeTime(date) {
  const now = new Date();
  const diff = now - date;
  
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const months = Math.floor(days / 30);
  const years = Math.floor(days / 365);

  if (years > 0) {
    const remainingMonths = months % 12;
    return `${years} year${years > 1 ? 's' : ''}, ${remainingMonths} month${remainingMonths > 1 ? 's' : ''} ago`;
  }
  if (months > 0) {
    return `${months} month${months > 1 ? 's' : ''} ago`;
  }
  return `${days} day${days > 1 ? 's' : ''} ago`;
}

module.exports = {
  getJoinDate,
  formatDate,
  getRelativeTime,
  MAX_FID_ESTIMATE: 950000 // Estimated for Nov 2025
};
