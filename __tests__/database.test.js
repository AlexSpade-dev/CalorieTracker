import fs from 'fs';
import path from 'path';

const read = (f) => fs.readFileSync(path.join(process.cwd(), f), 'utf8');
const schema = read('schema.sql');
const support = read('support-admin.sql');

// Row Level Security is what keeps one user's data away from another user.
describe('database security rules', () => {
  const tablesOf = (sql) => [...sql.matchAll(/create table (?:if not exists )?public\.(\w+)/g)].map((m) => m[1]);

  test('every table in schema.sql has row level security turned on', () => {
    const tables = tablesOf(schema);
    expect(tables.length).toBeGreaterThan(5);
    tables.forEach((t) => expect(schema).toContain(`alter table public.${t}`));
    tables.forEach((t) => expect(new RegExp(`alter table public\\.${t}\\s+enable row level security`).test(schema)).toBe(true));
  });

  test('every table in support-admin.sql has row level security turned on', () => {
    const tables = tablesOf(support);
    expect(tables).toContain('feedback');
    expect(tables).toContain('inquiries');
    tables.forEach((t) => expect(new RegExp(`alter table public\\.${t}\\s+enable row level security`).test(support)).toBe(true));
  });

  test('personal tables are limited to the owner', () => {
    ['meals', 'water_logs', 'weigh_ins'].forEach((t) => {
      expect(new RegExp(`on public\\.${t}\\s+for all using \\(user_id = auth\\.uid\\(\\)\\)`).test(schema)).toBe(true);
    });
  });

  test('no policy is wide open (using true)', () => {
    expect(/using\s*\(\s*true\s*\)/i.test(schema + support)).toBe(false);
    expect(/with check\s*\(\s*true\s*\)/i.test(schema + support)).toBe(false);
  });
});

describe('admin role protections', () => {
  test('a user cannot make themselves admin (guard trigger on profiles)', () => {
    expect(support).toContain('create or replace function public.guard_role()');
    expect(support).toContain('Only an admin can change roles');
    expect(support).toContain('create trigger profiles_guard_role before insert or update on public.profiles');
  });
  test('the role can only be user or admin', () => {
    expect(support).toContain("check (role in ('user','admin'))");
  });
  test('admin helper checks the profile of the signed-in user', () => {
    expect(support).toContain('create or replace function public.is_admin()');
    expect(support).toContain("id = auth.uid() and role = 'admin'");
  });
  test('admin statistics functions refuse non-admins and are closed to anonymous callers', () => {
    expect(support).toContain("if not public.is_admin() then raise exception 'Not allowed'");
    expect(support).toContain('revoke all on function public.admin_stats() from public, anon');
    expect(support).toContain('revoke all on function public.admin_users() from public, anon');
  });
});

describe('feedback and inquiry rules', () => {
  test('anyone (even before login) can send feedback, but only as themselves or anonymously', () => {
    expect(support).toContain('for insert to anon, authenticated');
    expect(support).toContain('user_id is null or user_id = auth.uid()');
  });
  test('feedback can only be read by its sender or an admin', () => {
    expect(support).toContain('using (user_id = auth.uid() or public.is_admin())');
  });
  test('only admins can change or delete feedback and inquiries', () => {
    expect(support).toContain('create policy "admin updates feedback"');
    expect(support).toContain('create policy "admin answers inquiries"');
    expect(support).toContain('create policy "admin deletes feedback"');
    expect(support).toContain('create policy "admin deletes inquiries"');
  });
  test('users can only ask open questions with no reply', () => {
    expect(support).toContain("with check (user_id = auth.uid() and status = 'open' and reply is null)");
  });
});
