// Checks every language and the sandbox limits. Run it inside the runner
// container, where the compilers and ulimits exist:
//   docker compose exec runner node test/selftest.js
import assert from 'node:assert/strict';
import { execute } from '../src/execute.js';

const SUM = {
  javascript: "const d=require('fs').readFileSync(0,'utf8').trim().split(/\\s+/).map(Number);console.log(d.slice(1).reduce((a,b)=>a+b,0))",
  python: 'import sys\nd=sys.stdin.read().split()\nprint(sum(map(int,d[1:])))',
  c: '#include <stdio.h>\nint main(){long long n,x,s=0;scanf("%lld",&n);while(n--){scanf("%lld",&x);s+=x;}printf("%lld\\n",s);return 0;}',
  cpp: '#include <bits/stdc++.h>\nint main(){long long n,x,s=0;std::cin>>n;while(n--){std::cin>>x;s+=x;}std::cout<<s<<"\\n";}',
  java: 'import java.util.*;\npublic class Main{public static void main(String[] a){Scanner sc=new Scanner(System.in);int n=sc.nextInt();long s=0;for(int i=0;i<n;i++)s+=sc.nextLong();System.out.println(s);}}',
};

let failures = 0;
async function check(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    console.log(`ok   ${name} (${Date.now() - t0}ms)`);
  } catch (err) {
    failures++;
    console.log(`FAIL ${name}: ${err.message}`);
  }
}

for (const [lang, code] of Object.entries(SUM)) {
  await check(`${lang}: sums stdin`, async () => {
    const r = await execute({ language: lang, code, tests: [{ input: '3\n1 2 3\n' }, { input: '2\n1000000000 1000000000\n' }] });
    if (r.compile) assert.equal(r.compile.ok, true, r.compile.output);
    assert.deepEqual(r.results.map((x) => x.stdout.trim()), ['6', '2000000000'], r.results[0]?.stderr);
  });
}

await check('c: compile errors are reported', async () => {
  const r = await execute({ language: 'c', code: 'int main(){ return x; }', tests: [{ input: '' }] });
  assert.equal(r.compile.ok, false);
  assert.match(r.compile.output, /x/);
  assert.equal(r.results.length, 0);
});
await check('java: compile errors are reported', async () => {
  const r = await execute({ language: 'java', code: 'public class Main { void f( }', tests: [{ input: '' }] });
  assert.equal(r.compile.ok, false);
});
await check('infinite loop hits the time limit', async () => {
  const r = await execute({ language: 'cpp', code: 'int main(){ volatile long x=0; for(;;) x++; }', tests: [{ input: '' }], timeLimitMs: 1000 });
  assert.equal(r.results[0].timedOut, true);
});
await check('memory bomb is stopped', async () => {
  const r = await execute({ language: 'c', code: '#include <stdlib.h>\n#include <string.h>\nint main(){ for(;;){ char*p=malloc(1<<24); if(!p) return 3; memset(p,1,1<<24);} }', tests: [{ input: '' }], timeLimitMs: 3000 });
  assert.notEqual(r.results[0].exitCode, 0);
});
await check('background children are killed', async () => {
  const r = await execute({ language: 'python', code: 'import os,time\nif os.fork()==0:\n    time.sleep(30)\nprint("parent done")', tests: [{ input: '' }], timeLimitMs: 2000 });
  assert.equal(r.results[0].stdout.trim(), 'parent done');
  assert.ok(r.results[0].timeMs < 2000, 'did not wait for the child');
});
await check('fork bomb is contained', async () => {
  const r = await execute({ language: 'c', code: '#include <unistd.h>\nint main(){ for(;;) fork(); }', tests: [{ input: '' }], timeLimitMs: 1500 });
  assert.ok(r.results[0].timedOut || r.results[0].exitCode !== 0);
  const after = await execute({ language: 'javascript', code: 'console.log("still alive")', tests: [{ input: '' }] });
  assert.equal(after.results[0].stdout.trim(), 'still alive');
});
await check('no network access', async () => {
  const r = await execute({ language: 'python', code: 'import socket\ntry:\n    socket.create_connection(("1.1.1.1", 80), timeout=2); print("CONNECTED")\nexcept Exception as e:\n    print("blocked")', tests: [{ input: '' }], timeLimitMs: 4000 });
  assert.equal(r.results[0].stdout.trim(), 'blocked');
});
await check('filesystem outside /tmp is read-only', async () => {
  const r = await execute({ language: 'python', code: 'try:\n    open("/app/pwned","w").write("x"); print("WROTE")\nexcept Exception as e:\n    print("blocked")', tests: [{ input: '' }] });
  assert.equal(r.results[0].stdout.trim(), 'blocked');
});
await check('environment is empty', async () => {
  const r = await execute({ language: 'python', code: 'import os\nprint(os.environ.get("RUNNER_TOKEN","none"))', tests: [{ input: '' }] });
  assert.equal(r.results[0].stdout.trim(), 'none');
});

console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
process.exit(failures ? 1 : 0);
