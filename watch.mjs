// Checks the live Prepload site from outside, as a visitor sees it. .github/workflows/watch.yml runs it.
const site = process.argv[2] ?? "https://prepare.antihero.in";
const problems = [];
const check = (ok, text) => {
  console.log((ok ? "ok    " : "FAIL  ") + text);
  if (!ok) problems.push(text);
};
const get = (path, options) =>
  fetch(site + path, {
    redirect: "manual",
    signal: AbortSignal.timeout(15000),
    ...options,
  });
async function timed(path, limit, times = 20) {
  const all = [];
  for (let i = 0; i < times; i++) {
    const start = performance.now();
    await (await get(path)).arrayBuffer();
    all.push(performance.now() - start);
  }
  const p95 = Math.round(
    all.sort((a, b) => a - b)[Math.ceil(times * 0.95) - 1],
  );
  check(p95 < limit, `${path} p95 ${p95} ms, limit ${limit} ms`);
}
try {
  const home = await get("/");
  check(home.status === 200, "landing page opens");
  check((await home.text()).includes("/api/auth/login/"), "and offers sign-in");
  for (const name of ["x-content-type-options", "strict-transport-security"])
    check(home.headers.has(name), name + " header");
  const lesson = await (await get("/concepts/sharding/")).text();
  check(lesson.includes("Sharding"), "a lesson opens");
  const script = lesson.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
  check(!!script && (await get(script)).status === 200, "its script loads");
  const login = await get("/api/auth/login/?with=google");
  check(login.status === 303, "sign-in starts");
  const cookie = login.headers.get("set-cookie") ?? "";
  check(
    /^__Host-/.test(cookie) && /HttpOnly; Secure; SameSite=Lax/.test(cookie),
    "with a protected cookie",
  );
  const locked = await get("/api/content/?page=design/h0/deep-dive");
  check(locked.status === 401, "protected text needs sign-in");
  await timed("/concepts/sharding/", 1500);
  await timed("/api/auth/session/", 2500);
} catch (error) {
  check(false, "stopped: " + error.message);
}
if (problems.length) process.exit(1);
