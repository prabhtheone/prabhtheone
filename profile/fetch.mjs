import { readFile, writeFile, mkdir } from 'node:fs/promises';
const { username } = JSON.parse(await readFile(new URL('config.json', import.meta.url)));
const token = process.env.GITHUB_TOKEN;

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${token}`, 'user-agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`GitHub API returned HTTP ${res.status}`);
  const json = await res.json();
  if (json.errors) throw new Error(json.errors.map(e => e.message).join('; '));
  return json.data;
}

async function main() {
  const { user } = await gql(`query($u:String!){user(login:$u){
    name bio followers{totalCount} pullRequests{totalCount} issues{totalCount}
    contributionsCollection{totalCommitContributions
      contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`, { u: username });
  const repos = [];
  let cursor = null;
  do {
    const { user: u } = await gql(`query($u:String!,$c:String){user(login:$u){
      repositories(first:50,after:$c,ownerAffiliations:OWNER,privacy:PUBLIC){
        pageInfo{hasNextPage endCursor}
        nodes{name isFork stargazerCount
          defaultBranchRef{target{... on Commit{history(first:3){nodes{messageHeadline committedDate author{user{login}}}}}}}
          languages(first:100){edges{size node{name}}}}}}}`, { u: username, c: cursor });
    repos.push(...u.repositories.nodes);
    cursor = u.repositories.pageInfo.hasNextPage ? u.repositories.pageInfo.endCursor : null;
  } while (cursor);

  const languages = {};
  for (const r of repos.filter(r => !r.isFork))
    for (const e of r.languages.edges) languages[e.node.name] = (languages[e.node.name] ?? 0) + e.size;
  const c = user.contributionsCollection;
  const data = {
    fetchedAt: new Date().toISOString(),
    name: user.name, bio: user.bio, followers: user.followers.totalCount,
    commits: c.totalCommitContributions,
    pullRequests: user.pullRequests.totalCount,
    issues: user.issues.totalCount,
    stars: repos.reduce((n, r) => n + r.stargazerCount, 0),
    repositories: repos.length,
    languages,
    recentCommits: repos.flatMap(r => (r.defaultBranchRef?.target.history.nodes ?? [])
      .filter(x => x.author.user?.login === username)
      .map(x => ({ repo: r.name, message: x.messageHeadline, date: x.committedDate })))
      .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10),
    days: c.contributionCalendar.weeks.flatMap(w => w.contributionDays)
      .map(d => ({ date: d.date, count: d.contributionCount })),
  };
  await mkdir(new URL('data/', import.meta.url), { recursive: true });
  await writeFile(new URL('data/github.json', import.meta.url), JSON.stringify(data, null, 2));
  console.log(`Saved ${repos.length} repositories and ${data.days.length} days.`);
}

if (!token) console.log('GITHUB_TOKEN is not set. Skipping fetch; nothing was changed.');
else await main().catch(e => console.log(`Fetch failed, existing data kept: ${e.message}`));
