// Draws the two pictures on my profile page that change over time: the snake and the stats card.
// .github/workflows/cards.yml runs this once a day and puts the result on the "output" branch.
// To try it on a computer: GITHUB_TOKEN=... node scripts/cards.mjs out
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const QUERY = `query ($login: String!) {
  user(login: $login) {
    createdAt
    avatarUrl(size: 88)
    followers { totalCount }
    following { totalCount }
    starredRepositories { totalCount }
    watching { totalCount }
    issues { totalCount }
    issueComments { totalCount }
    contributionsCollection {
      totalCommitContributions
      contributionCalendar { weeks { contributionDays { date contributionLevel } } }
    }
    repositories(first: 100, ownerAffiliations: OWNER, privacy: PUBLIC) {
      totalCount
      totalDiskUsage
      nodes {
        name
        isFork
        stargazerCount
        watchers { totalCount }
        licenseInfo { spdxId }
        languages(first: 20, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name color } } }
        releases(first: 30, orderBy: { field: CREATED_AT, direction: DESC }) {
          totalCount
          nodes { name tagName publishedAt isDraft releaseAssets(first: 20) { nodes { downloadCount } } }
        }
      }
    }
  }
}`;
const LEVELS = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];

// GitHub's own icons (Octicons, MIT license)
const ICONS = {
  clock: 'M1.5 8a6.5 6.5 0 1113 0 6.5 6.5 0 01-13 0zM8 0a8 8 0 100 16A8 8 0 008 0zm.5 4.75a.75.75 0 00-1.5 0v3.5a.75.75 0 00.471.696l2.5 1a.75.75 0 00.557-1.392L8.5 7.742V4.75z',
  people: 'M2 5.5a3.5 3.5 0 1 1 5.898 2.549 5.508 5.508 0 0 1 3.034 4.084.75.75 0 1 1-1.482.235 4 4 0 0 0-7.9 0 .75.75 0 0 1-1.482-.236A5.507 5.507 0 0 1 3.102 8.05 3.493 3.493 0 0 1 2 5.5ZM11 4a3.001 3.001 0 0 1 2.22 5.018 5.01 5.01 0 0 1 2.56 3.012.749.749 0 0 1-.885.954.752.752 0 0 1-.549-.514 3.507 3.507 0 0 0-2.522-2.372.75.75 0 0 1-.574-.73v-.352a.75.75 0 0 1 .416-.672A1.5 1.5 0 0 0 11 5.5.75.75 0 0 1 11 4Zm-5.5-.5a2 2 0 1 0-.001 3.999A2 2 0 0 0 5.5 3.5Z',
  graph: 'M1.5 1.75a.75.75 0 00-1.5 0v12.5c0 .414.336.75.75.75h14.5a.75.75 0 000-1.5H1.5V1.75zm14.28 2.53a.75.75 0 00-1.06-1.06L10 7.94 7.53 5.47a.75.75 0 00-1.06 0L3.22 8.72a.75.75 0 001.06 1.06L7 7.06l2.47 2.47a.75.75 0 001.06 0l5.25-5.25z',
  commit: 'M10.5 7.75a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0zm1.43.75a4.002 4.002 0 01-7.86 0H.75a.75.75 0 110-1.5h3.32a4.001 4.001 0 017.86 0h3.32a.75.75 0 110 1.5h-3.32z',
  heart: 'M4.25 2.5c-1.336 0-2.75 1.164-2.75 3 0 2.15 1.58 4.144 3.365 5.682A20.565 20.565 0 008 13.393a20.561 20.561 0 003.135-2.211C12.92 9.644 14.5 7.65 14.5 5.5c0-1.836-1.414-3-2.75-3-1.373 0-2.609.986-3.029 2.456a.75.75 0 01-1.442 0C6.859 3.486 5.623 2.5 4.25 2.5zM8 14.25l-.345.666-.002-.001-.006-.003-.018-.01a7.643 7.643 0 01-.31-.17 22.075 22.075 0 01-3.434-2.414C2.045 10.731 0 8.35 0 5.5 0 2.836 2.086 1 4.25 1 5.797 1 7.153 1.802 8 3.02 8.847 1.802 10.203 1 11.75 1 13.914 1 16 2.836 16 5.5c0 2.85-2.045 5.231-3.885 6.818a22.08 22.08 0 01-3.744 2.584l-.018.01-.006.003h-.002L8 14.25z',
  issue: 'M8 9.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3z M8 0a8 8 0 100 16A8 8 0 008 0zM1.5 8a6.5 6.5 0 1113 0 6.5 6.5 0 01-13 0z',
  star: 'M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Zm0 2.445L6.615 5.5a.75.75 0 0 1-.564.41l-3.097.45 2.24 2.184a.75.75 0 0 1 .216.664l-.528 3.084 2.769-1.456a.75.75 0 0 1 .698 0l2.77 1.456-.53-3.084a.75.75 0 0 1 .216-.664l2.24-2.183-3.096-.45a.75.75 0 0 1-.564-.41L8 2.694Z',
  comment: 'M2.75 2.5a.25.25 0 00-.25.25v7.5c0 .138.112.25.25.25h2a.75.75 0 01.75.75v2.19l2.72-2.72a.75.75 0 01.53-.22h4.5a.25.25 0 00.25-.25v-7.5a.25.25 0 00-.25-.25H2.75zM1 2.75C1 1.784 1.784 1 2.75 1h10.5c.966 0 1.75.784 1.75 1.75v7.5A1.75 1.75 0 0113.25 12H9.06l-2.573 2.573A1.457 1.457 0 014 13.543V12H2.75A1.75 1.75 0 011 10.25v-7.5z',
  eye: 'M1.679 7.932c.412-.621 1.242-1.75 2.366-2.717C5.175 4.242 6.527 3.5 8 3.5c1.473 0 2.824.742 3.955 1.715 1.124.967 1.954 2.096 2.366 2.717a.119.119 0 010 .136c-.412.621-1.242 1.75-2.366 2.717C10.825 11.758 9.473 12.5 8 12.5c-1.473 0-2.824-.742-3.955-1.715C2.92 9.818 2.09 8.69 1.679 8.068a.119.119 0 010-.136zM8 2c-1.981 0-3.67.992-4.933 2.078C1.797 5.169.88 6.423.43 7.1a1.619 1.619 0 000 1.798c.45.678 1.367 1.932 2.637 3.024C4.329 13.008 6.019 14 8 14c1.981 0 3.67-.992 4.933-2.078 1.27-1.091 2.187-2.345 2.637-3.023a1.619 1.619 0 000-1.798c-.45-.678-1.367-1.932-2.637-3.023C11.671 2.992 9.981 2 8 2zm0 8a2 2 0 100-4 2 2 0 000 4z',
  repo: 'M2 2.5A2.5 2.5 0 0 1 4.5 0h8.75a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-2.5a.75.75 0 0 1 0-1.5h1.75v-2h-8a1 1 0 0 0-.714 1.7.75.75 0 1 1-1.072 1.05A2.495 2.495 0 0 1 2 11.5Zm10.5-1h-8a1 1 0 0 0-1 1v6.708A2.486 2.486 0 0 1 4.5 9h8ZM5 12.25a.25.25 0 0 1 .25-.25h3.5a.25.25 0 0 1 .25.25v3.25a.25.25 0 0 1-.4.2l-1.45-1.087a.249.249 0 0 0-.3 0L5.4 15.7a.25.25 0 0 1-.4-.2Z',
  law: 'M8.75.75a.75.75 0 00-1.5 0V2h-.984c-.305 0-.604.08-.869.23l-1.288.737A.25.25 0 013.984 3H1.75a.75.75 0 000 1.5h.428L.066 9.192a.75.75 0 00.154.838l.53-.53-.53.53v.001l.002.002.002.002.006.006.016.015.045.04a3.514 3.514 0 00.686.45A4.492 4.492 0 003 11c.88 0 1.556-.22 2.023-.454a3.515 3.515 0 00.686-.45l.045-.04.016-.015.006-.006.002-.002.001-.002L5.25 9.5l.53.53a.75.75 0 00.154-.838L3.822 4.5h.162c.305 0 .604-.08.869-.23l1.289-.737a.25.25 0 01.124-.033h.984V13h-2.5a.75.75 0 000 1.5h6.5a.75.75 0 000-1.5h-2.5V3.5h.984a.25.25 0 01.124.033l1.29.736c.264.152.563.231.868.231h.162l-2.112 4.692a.75.75 0 00.154.838l.53-.53-.53.53v.001l.002.002.002.002.006.006.016.015.045.04a3.517 3.517 0 00.686.45A4.492 4.492 0 0013 11c.88 0 1.556-.22 2.023-.454a3.512 3.512 0 00.686-.45l.045-.04.01-.01.006-.005.006-.006.002-.002.001-.002-.529-.531.53.53a.75.75 0 00.154-.838L13.823 4.5h.427a.75.75 0 000-1.5h-2.234a.25.25 0 01-.124-.033l-1.29-.736A1.75 1.75 0 009.735 2H8.75V.75zM1.695 9.227c.285.135.718.273 1.305.273s1.02-.138 1.305-.273L3 6.327l-1.305 2.9zm10 0c.285.135.718.273 1.305.273s1.02-.138 1.305-.273L13 6.327l-1.305 2.9z',
  tag: 'M2.5 7.775V2.75a.25.25 0 01.25-.25h5.025a.25.25 0 01.177.073l6.25 6.25a.25.25 0 010 .354l-5.025 5.025a.25.25 0 01-.354 0l-6.25-6.25a.25.25 0 01-.073-.177zm-1.5 0V2.75C1 1.784 1.784 1 2.75 1h5.025c.464 0 .91.184 1.238.513l6.25 6.25a1.75 1.75 0 010 2.474l-5.026 5.026a1.75 1.75 0 01-2.474 0l-6.25-6.25A1.75 1.75 0 011 7.775zM6 5a1 1 0 100 2 1 1 0 000-2z',
  database: 'M2.5 3.5c0-.133.058-.318.282-.55.227-.237.592-.484 1.1-.708C4.899 1.795 6.354 1.5 8 1.5c1.647 0 3.102.295 4.117.742.51.224.874.47 1.101.707.224.233.282.418.282.551 0 .133-.058.318-.282.55-.227.237-.592.484-1.1.708C11.101 5.205 9.646 5.5 8 5.5c-1.647 0-3.102-.295-4.117-.742-.51-.224-.874-.47-1.101-.707-.224-.233-.282-.418-.282-.551zM1 3.5c0-.626.292-1.165.7-1.59.406-.422.956-.767 1.579-1.041C4.525.32 6.195 0 8 0c1.805 0 3.475.32 4.722.869.622.274 1.172.62 1.578 1.04.408.426.7.965.7 1.591v9c0 .626-.292 1.165-.7 1.59-.406.422-.956.767-1.579 1.041C11.476 15.68 9.806 16 8 16c-1.805 0-3.475-.32-4.721-.869-.623-.274-1.173-.62-1.579-1.04-.408-.426-.7-.965-.7-1.591v-9zM2.5 8V5.724c.241.15.503.286.779.407C4.525 6.68 6.195 7 8 7c1.805 0 3.475-.32 4.722-.869.275-.121.537-.257.778-.407V8c0 .133-.058.318-.282.55-.227.237-.592.484-1.1.708C11.101 9.705 9.646 10 8 10c-1.647 0-3.102-.295-4.117-.742-.51-.224-.874-.47-1.101-.707C2.558 8.318 2.5 8.133 2.5 8zm0 2.225V12.5c0 .133.058.318.282.55.227.237.592.484 1.1.708 1.016.447 2.471.742 4.118.742 1.647 0 3.102-.295 4.117-.742.51-.224.874-.47 1.101-.707.224-.233.282-.418.282-.551v-2.275c-.241.15-.503.285-.778.406-1.247.549-2.917.869-4.722.869-1.805 0-3.475-.32-4.721-.869a6.236 6.236 0 01-.779-.406z',
  download: 'M2.75 14A1.75 1.75 0 0 1 1 12.25v-2.5a.75.75 0 0 1 1.5 0v2.5c0 .138.112.25.25.25h10.5a.25.25 0 0 0 .25-.25v-2.5a.75.75 0 0 1 1.5 0v2.5A1.75 1.75 0 0 1 13.25 14Z M7.25 7.689V2a.75.75 0 0 1 1.5 0v5.689l1.97-1.969a.749.749 0 1 1 1.06 1.06l-3.25 3.25a.749.749 0 0 1-1.06 0L4.22 6.78a.749.749 0 1 1 1.06-1.06l1.97 1.969Z',
  package: 'm8.878.392 5.25 3.045c.54.314.872.89.872 1.514v6.098a1.75 1.75 0 0 1-.872 1.514l-5.25 3.045a1.75 1.75 0 0 1-1.756 0l-5.25-3.045A1.75 1.75 0 0 1 1 11.049V4.951c0-.624.332-1.201.872-1.514L7.122.392a1.75 1.75 0 0 1 1.756 0ZM7.875 1.69l-4.63 2.685L8 7.133l4.755-2.758-4.63-2.685a.248.248 0 0 0-.25 0ZM2.5 5.677v5.372c0 .09.047.171.125.216l4.625 2.683V8.432Zm6.25 8.271 4.625-2.683a.25.25 0 0 0 .125-.216V5.677L8.75 8.432Z',
  code: 'M1.5 2.75a.25.25 0 01.25-.25h12.5a.25.25 0 01.25.25v8.5a.25.25 0 01-.25.25h-6.5a.75.75 0 00-.53.22L4.5 14.44v-2.19a.75.75 0 00-.75-.75h-2a.25.25 0 01-.25-.25v-8.5zM1.75 1A1.75 1.75 0 000 2.75v8.5C0 12.216.784 13 1.75 13H3v1.543a1.457 1.457 0 002.487 1.03L8.061 13h6.189A1.75 1.75 0 0016 11.25v-8.5A1.75 1.75 0 0014.25 1H1.75zm5.03 3.47a.75.75 0 010 1.06L5.31 7l1.47 1.47a.75.75 0 01-1.06 1.06l-2-2a.75.75 0 010-1.06l2-2a.75.75 0 011.06 0zm2.44 0a.75.75 0 000 1.06L10.69 7 9.22 8.47a.75.75 0 001.06 1.06l2-2a.75.75 0 000-1.06l-2-2a.75.75 0 00-1.06 0z'
};

const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sum = (list, value) => list.reduce((total, item) => total + value(item), 0);
const count = (n, one, many = one + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const shortDate = date => date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' });

/** Three tries, then an error. An error stops the job, so the last good pictures stay on the page. */
async function ask(url, options, read) {
  for (let turn = 1; ; turn++) {
    try {
      const answer = await fetch(url, { ...options, signal: AbortSignal.timeout(20_000) });
      if (!answer.ok) throw new Error(`${new URL(url).host} answered ${answer.status}`);
      return await read(answer);
    } catch (error) {
      if (turn === 3) throw error;
      await new Promise(done => setTimeout(done, turn * 5000));
    }
  }
}
const fetchUser = (login, token) => ask('https://api.github.com/graphql', {
  method: 'POST',
  headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'user-agent': 'profile-cards' },
  body: JSON.stringify({ query: QUERY, variables: { login } })
}, async answer => {
  const { data, errors } = await answer.json();
  if (errors?.length || !data?.user) throw new Error(errors?.map(e => e.message).join('; ') || 'No such user');
  return data.user;
});
const fetchPhoto = url => ask(url, {}, async answer => `data:${answer.headers.get('content-type')};base64,${Buffer.from(await answer.arrayBuffer()).toString('base64')}`);

/** Every day of the contribution graph as { x: week, y: weekday, date, shade: 0-4 }. */
export function daysFrom(user) {
  return user.contributionsCollection.contributionCalendar.weeks.flatMap((week, x) =>
    week.contributionDays.map(d => ({ x, y: new Date(d.date).getUTCDay(), date: d.date, shade: LEVELS.indexOf(d.contributionLevel) })));
}

/** The numbers on the stats card. Languages count my own code only: no forks, and not this page. */
export function factsFrom(user, login, today = new Date()) {
  const repos = user.repositories.nodes, own = repos.filter(r => !r.isFork && r.name !== login);
  const born = new Date(user.createdAt), birthday = new Date(born);
  birthday.setUTCFullYear(today.getUTCFullYear());
  const sizes = new Map(), licenses = new Map();
  for (const r of own) for (const { size, node } of r.languages.edges) sizes.set(node.name, { size: size + (sizes.get(node.name)?.size || 0), color: node.color || '#8b949e' });
  for (const r of repos) { const id = r.licenseInfo?.spdxId; if (id && id !== 'NOASSERTION') licenses.set(id, 1 + (licenses.get(id) || 0)); }
  const code = sum([...sizes.values()], l => l.size);
  const releases = repos.flatMap(r => r.releases.nodes.filter(n => !n.isDraft && n.publishedAt).map(n => ({ ...n, title: n.name || `${r.name} ${n.tagName}` })));
  const latest = releases.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0];
  return {
    login,
    asOf: shortDate(today),
    years: today.getUTCFullYear() - born.getUTCFullYear() - (today < birthday ? 1 : 0),
    followers: user.followers.totalCount,
    following: user.following.totalCount,
    starred: user.starredRepositories.totalCount,
    watching: user.watching.totalCount,
    commits: user.contributionsCollection.totalCommitContributions,
    issues: user.issues.totalCount,
    comments: user.issueComments.totalCount,
    repos: user.repositories.totalCount,
    megabytes: Math.round(user.repositories.totalDiskUsage / 1000),
    stars: sum(repos, r => r.stargazerCount),
    watchers: sum(repos, r => r.watchers.totalCount),
    releases: sum(repos, r => r.releases.totalCount),
    downloads: sum(releases, n => sum(n.releaseAssets.nodes, a => a.downloadCount)),
    license: [...licenses].sort((a, b) => b[1] - a[1])[0]?.[0] || '',
    latest: latest ? [latest.title, shortDate(new Date(latest.publishedAt))] : null,
    languages: [...sizes].map(([name, l]) => [name, Math.round(l.size / code * 100), l.color]).sort((a, b) => b[1] - a[1]).filter(l => l[1] > 0)
  };
}

/** Closed walk over the graph that visits every colored square, palest first, without crossing its own body. */
function snakeWalk(days, weeks) {
  const shade = new Map(days.filter(d => d.shade).map(d => [d.x + ',' + d.y, d.shade]));
  const left = new Map(shade), path = [[0, -1], [1, -1], [2, -1], [3, -1]];
  const wander = (x, y) => Math.abs(Math.sin(x * 127.1 + y * 311.7) * 43758.5453) % 1;
  const walk = (isGoal, upTo, alsoAvoid = []) => {
    const from = path[path.length - 1], avoid = new Set([...path.slice(-4, -1), ...alsoAvoid].map(String));
    const best = new Map([[String(from), 0]]), prev = new Map(), done = new Set(), queue = [[0, from]];
    while (queue.length) {
      queue.sort((a, b) => b[0] - a[0]);
      const [cost, p] = queue.pop(), k = String(p);
      if (done.has(k)) continue;
      done.add(k);
      if (p !== from && isGoal(p)) {
        const steps = [];
        for (let q = p; q !== from; q = prev.get(String(q))) steps.unshift(q);
        path.push(...steps);
        steps.forEach(q => left.delete(String(q)));
        return true;
      }
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const q = [p[0] + dx, p[1] + dy], id = String(q);
        if (q[0] < -1 || q[0] > weeks || q[1] < -1 || q[1] > 7 || avoid.has(id) || done.has(id)) continue;
        const c = cost + 1 + 1.6 * wander(...q) + ((left.get(id) || 0) > upTo ? 40 : 0);
        if (c < (best.get(id) ?? Infinity)) { best.set(id, c); prev.set(id, p); queue.push([c, q]); }
      }
    }
    return false;
  };
  const visit = (x, y) => walk(p => p[0] === x && p[1] === y, 4);
  const quiet = shade.size < 6;                                      // few squares: take the scenic route
  if (quiet) { visit(8, 5); visit(19, 1); visit(30, 5); }
  for (let level = 1; level <= 4; level++) while ([...left.values()].includes(level) && walk(p => left.get(String(p)) === level, level));
  if (quiet) visit(weeks - 4, 5);
  walk(p => p[0] === -1 && p[1] === -1, 4, path.slice(0, 3));
  return path;
}
export function snakeSVG(days) {
  const weeks = days[days.length - 1].x + 1;
  const path = snakeWalk(days, weeks), n = path.length, time = n * 100, pc = k => +(k / n * 100).toFixed(2);
  const fill = ['#161b22', '#01311f', '#034525', '#0f6d31', '#00c647'], eaten = new Map();
  path.forEach((p, k) => { if (!eaten.has(String(p))) eaten.set(String(p), k); });
  const meals = days.filter(d => d.shade).map(d => ({ ...d, k: eaten.get(d.x + ',' + d.y) })).filter(d => d.k !== undefined).sort((a, b) => a.k - b.k);
  const go = k => { const [x, y] = path[k % n]; return `transform:translate(${x * 16}px,${y * 16}px)`; };
  const turn = k => { const a = path[(k + n - 1) % n], b = path[k % n], c = path[(k + 1) % n]; return b[0] - a[0] !== c[0] - b[0] || b[1] - a[1] !== c[1] - b[1]; };
  let css = '@keyframes s{' + Array.from({ length: n + 1 }, (_, k) => k === 0 || k === n || turn(k) ? `${pc(k)}%{${go(k)}}` : '').join('') + '}';
  css += `.c{fill:${fill[0]};stroke:#1b1f230a}.s{fill:purple;animation:s ${time}ms linear infinite}`;
  const wide = (weeks * 16 - 4) / Math.max(1, meals.length), grow = Math.max(1, 14 / Math.max(1, meals.length));
  let bar = '';
  meals.forEach((d, i) => {
    css += `@keyframes c${i}{${pc(d.k)}%{fill:${fill[d.shade]}}${pc(d.k + .3)}%,100%{fill:${fill[0]}}}.c${i}{fill:${fill[d.shade]};animation:c${i} ${time}ms linear infinite}`;
    css += `@keyframes b${i}{0%,${pc(d.k)}%{transform:scaleX(0)}${pc(Math.min(n, d.k + grow))}%,100%{transform:scaleX(1)}}.b${i}{transform-origin:${(i * wide).toFixed(1)}px 0;animation:b${i} ${time}ms linear infinite}`;
    bar += `<rect class="b${i}" x="${(i * wide).toFixed(1)}" y="142" width="${(wide + .5).toFixed(1)}" height="12" fill="${fill[d.shade]}"/>`;
  });
  css += '@media (prefers-reduced-motion:reduce){*{animation:none!important}}';
  const meal = new Map(meals.map((d, i) => [d.date, i]));
  const squares = days.map(d => `<rect class="c${meal.has(d.date) ? ' c' + meal.get(d.date) : ''}" x="${d.x * 16 + 2}" y="${d.y * 16 + 2}" width="12" height="12" rx="2"/>`).join('');
  const body = [15, 12.5, 11, 9].map((size, i) => `<rect class="s" x="${8 - size / 2}" y="${8 - size / 2}" width="${size}" height="${size}" rx="${(size / 3.4).toFixed(1)}" style="animation-delay:${i * 100 - time}ms"/>`).reverse().join('');
  const w = weeks * 16 + 32;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-16 -32 ${w} 192" width="${w}" height="192"><style>${css}</style>${squares}${bar}${body}</svg>`;
}

export function statsSVG(f, photo) {
  const blue = '#0366d6', grey = '#777', right = 246;
  const cut = text => text.length > 28 ? text.slice(0, 27).trimEnd() + '\u2026' : text;
  let y = 0, out = '';
  const pic = (name, x, top, color) => `<path fill="${color}" fill-rule="evenodd" transform="translate(${x} ${top})" d="${ICONS[name]}"/>`;
  const head = (x, name, text) => pic(name, x, y - 13, grey) + `<text x="${x + 26}" y="${y}" font-size="16" fill="${blue}">${esc(text)}</text>`;
  const line = (x, name, text) => pic(name, x, y - 12.5, '#959da5') + `<text x="${x + 26}" y="${y}" font-size="14" fill="${grey}">${esc(text)}</text>`;
  const rows = list => { for (const [a, b] of list) { y += 21; out += line(0, ...a) + (b ? line(right, ...b) : ''); } };
  y = 22;
  out += `<clipPath id="p"><circle cx="11" cy="15" r="11"/></clipPath><image href="${esc(photo)}" x="0" y="4" width="22" height="22" clip-path="url(#p)" preserveAspectRatio="xMidYMid slice"/><text x="30" y="${y}" font-size="20" font-weight="600" fill="${blue}">${esc(f.login)}</text>`;
  y += 3; rows([[['clock', `Joined GitHub ${count(f.years, 'year')} ago`], ['people', `Followed by ${count(f.followers, 'user')}`]]]);
  y += 34; out += head(0, 'graph', 'Activity') + head(right, 'people', 'Community stats');
  rows([
    [['commit', count(f.commits, 'commit')], ['heart', `Following ${count(f.following, 'user')}`]],
    [['issue', `${count(f.issues, 'issue')} opened`], ['star', `Starred ${count(f.starred, 'repository', 'repositories')}`]],
    [['comment', count(f.comments, 'issue comment')], ['eye', `Watching ${count(f.watching, 'repository', 'repositories')}`]]
  ]);
  y += 34; out += head(0, 'repo', count(f.repos, 'Repository', 'Repositories'));
  rows([
    [['law', f.license ? `Prefers ${f.license} license` : 'No license'], ['star', count(f.stars, 'star')]],
    [['tag', count(f.releases, 'release')], ['eye', count(f.watchers, 'watcher')]],
    [['database', `${f.megabytes.toLocaleString('en-US')} MB used`], ['download', count(f.downloads, 'download')]]
  ]);
  if (f.latest) {
    y += 34; out += head(0, 'tag', 'Latest release');
    rows([[['package', cut(f.latest[0])], ['clock', f.latest[1]]]]);
  }
  if (f.languages.length) {
    y += 34; out += head(0, 'code', count(f.languages.length, 'Language'));
    y += 44;
    f.languages.slice(0, 4).forEach(([name, share, color], i) => {
      const x = 60 + i * 120, r = 25, round = 2 * Math.PI * r;
      out += `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#7f7f7f" stroke-opacity=".22" stroke-width="6"/><circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${esc(color)}" stroke-width="6" stroke-dasharray="${(round * share / 100).toFixed(1)} ${round.toFixed(1)}" transform="rotate(-90 ${x} ${y})"/>`;
      out += `<text x="${x}" y="${y + 5}" font-size="14" font-weight="600" text-anchor="middle" fill="${grey}">${share}%</text><text x="${x}" y="${y + 47}" font-size="13" text-anchor="middle" fill="${grey}">${esc(name)}</text>`;
    });
  }
  y += 76;
  out += `<text x="480" y="${y}" font-size="10" font-style="italic" text-anchor="end" fill="${grey}">Public numbers from ${esc(f.asOf)}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 ${y + 6}" width="480" height="${y + 6}" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Helvetica,Arial,sans-serif">${out}</svg>`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const login = process.env.GITHUB_REPOSITORY_OWNER || 'viksra', folder = process.argv[2] || 'out';
  const user = await fetchUser(login, process.env.GITHUB_TOKEN), facts = factsFrom(user, login);
  const pictures = { 'snake.svg': snakeSVG(daysFrom(user)), 'stats.svg': statsSVG(facts, await fetchPhoto(user.avatarUrl)) };
  await mkdir(folder, { recursive: true });
  for (const [name, svg] of Object.entries(pictures)) await writeFile(join(folder, name), svg);
  console.log(facts);
}
