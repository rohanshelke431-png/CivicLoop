import { useEffect, useState, useRef } from 'react';
import {
  MapPin,
  Plus,
  Search,
  List,
  Map as MapIcon,
  Bell,
  ArrowUp,
  MessageCircle,
  ChevronRight,
  ChevronLeft,
  LogOut,
  UsersRound,
  Milestone,
  Trash2,
  Droplets,
  Lightbulb,
  Waves,
  Blocks,
  ClipboardList,
  CircleCheck,
  Clock3,
  Flag,
  RefreshCw,
} from 'lucide-react';
import { api, date, stages } from './api';
import { Modal, Auth, ReportForm, Details, Users } from './Forms';
import MapView from './MapView';
import Skyline from './Skyline';

const icons = {
  Roads: Milestone,
  Garbage: Trash2,
  'Water Supply': Droplets,
  Streetlights: Lightbulb,
  Drainage: Waves,
  Other: Blocks,
};
const metrics = [ClipboardList, Flag, Clock3, CircleCheck];
const tabs = {
  'All reports': '',
  'My reports': '/mine',
  'Staff queue': '/queue',
};
const empty = { issues: [], user: null, items: [], users: [], categories: [] };

export default function App() {
  const [data, setData] = useState(empty),
    [view, setView] = useState('All reports');
  const { user, issues, items, users, categories } = data;
  const [query, search] = useState(''),
    [category, choose] = useState(''),
    [filter, select] = useState(''),
    [sort, order] = useState('Newest');
  const [page, flip] = useState(0),
    [map, toggle] = useState(false);
  const [modal, show] = useState(''),
    [issue, setIssue] = useState(null),
    [after, resume] = useState('');
  const [busy, wait] = useState(false),
    [error, warn] = useState(''),
    [loading, load] = useState(true);
  const locked = useRef(false);
  async function run(task) {
    if (locked.current) return;
    locked.current = true;
    wait(true);
    warn('');
    try {
      await task();
    } catch (e) {
      warn(e.message);
    } finally {
      locked.current = false;
      wait(false);
      load(false);
    }
  }
  function reset() {
    search('');
    choose('');
    select('');
    order('Newest');
    flip(0);
  }
  function close() {
    show('');
    warn('');
    resume('');
  }
  async function refresh(target = view) {
    const [{ user: u }, { departments }] = await Promise.all([
      api('/auth/me'),
      api('/health'),
    ]);
    if (!u || (target === 'Staff queue' && u.role === 'citizen'))
      target = 'All reports';
    const [feed, notifications, people] = await Promise.all([
      api('/issues' + tabs[target]),
      u ? api('/notifications') : { items: [] },
      u?.role === 'admin' ? api('/admin/users') : { users: [] },
    ]);
    setData({
      user: u,
      categories: departments,
      issues: feed.issues,
      items: notifications.items,
      users: people.users,
    });
    setView(target);
  }
  useEffect(() => {
    run(() => refresh());
  }, []);
  function tab(target) {
    run(async () => {
      await refresh(target);
      reset();
    });
  }
  function signIn(action = '') {
    resume(action);
    show('auth');
  }
  function open(id) {
    run(async () => {
      setIssue((await api('/issues/' + id)).issue);
      show('details');
    });
  }
  function update(action, body = {}, done) {
    run(async () => {
      try {
        const result = await api(
          '/issues/' + issue._id + '/' + action,
          'PATCH',
          { ...body, rev: issue.rev },
        );
        setIssue(result.issue);
        done?.();
      } catch (e) {
        setIssue((await api('/issues/' + issue._id)).issue);
        throw e;
      } finally {
        await refresh();
      }
    });
  }
  const filtered = issues.filter(
    (i) =>
      (!filter || i.status === filter) &&
      (!category || category === i.category) &&
      [i.title, i.description, i.location, i.category]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  if (sort === 'Most votes') filtered.sort((a, b) => b.upvotes - a.upvotes);
  if (sort === 'Oldest') filtered.reverse();
  const start =
    Math.min(page, Math.max(0, Math.ceil(filtered.length / 6) - 1)) * 6;
  const message = error && (
    <div role="alert" className="error">
      {error}
    </div>
  );
  return (
    <>
      <header>
        <div className="wrap spread">
          <div className="brand">
            <span>
              <MapPin size={23} strokeWidth={2.7} />
            </span>
            CivicLoop
          </div>
          <nav className="line">
            {user ? (
              <>
                <span className="who">
                  {user.name}
                  <small>
                    {user.role}
                    {user.department ? ' · ' + user.department : ''}
                  </small>
                </span>
                {user.role === 'admin' && (
                  <button
                    className="icon"
                    title="Manage users"
                    aria-label="Manage users"
                    onClick={() => show('users')}
                  >
                    <UsersRound />
                  </button>
                )}
                <button
                  className="icon"
                  aria-label="Notifications"
                  onClick={() =>
                    run(async () => {
                      await refresh();
                      show('alerts');
                    })
                  }
                >
                  <Bell />
                  {items.some((i) => i.unread) && <i />}
                </button>
                <button
                  className="icon"
                  aria-label="Sign out"
                  title="Sign out"
                  onClick={() =>
                    run(async () => {
                      await api('/auth/logout', 'POST');
                      setData(empty);
                      setIssue(null);
                      reset();
                      await refresh('All reports');
                    })
                  }
                >
                  <LogOut />
                </button>
              </>
            ) : (
              <button className="outline" onClick={() => signIn()}>
                Sign in
              </button>
            )}
          </nav>
        </div>
      </header>
      <main className="wrap">
        <section className="hero">
          <Skyline />
          <div>
            <div className="eyebrow">Community dashboard</div>
            <h1>Neighbourhood reports</h1>
            <p>Report a local issue and follow it through to resolution.</p>
            <button
              className="primary"
              onClick={() => (user ? show('report') : signIn('report'))}
            >
              <Plus size={18} /> Report an issue
            </button>
          </div>
        </section>
        <div className="stats">
          {['Total reports', ...stages].map((s, n) => {
            const Icon = metrics[n];
            return (
              <button
                className={'stat ' + (filter === s ? 'active' : '')}
                key={s}
                onClick={() => {
                  select(n && filter !== s ? s : '');
                  flip(0);
                }}
              >
                <span className={'metric c' + n}>
                  <Icon size={21} />
                </span>
                <span>
                  {s}
                  <strong>
                    {loading
                      ? '—'
                      : n
                        ? issues.filter((i) => i.status === s).length
                        : issues.length}
                  </strong>
                </span>
              </button>
            );
          })}
        </div>
        <div className="spread tabs">
          <div className="line">
            {Object.keys(tabs)
              .filter(
                (_, n) => !n || (user && (n === 1 || user.role !== 'citizen')),
              )
              .map((t) => (
                <button
                  key={t}
                  className={t === view ? 'selected' : ''}
                  onClick={() => tab(t)}
                >
                  {t}
                </button>
              ))}
          </div>
          <div className="line">
            <button
              className="icon"
              aria-label="Refresh"
              onClick={() => run(() => refresh())}
            >
              <RefreshCw size={16} />
            </button>
            <div className="switch">
              <button aria-pressed={!map} onClick={() => toggle(false)}>
                <List size={16} /> List
              </button>
              <button aria-pressed={map} onClick={() => toggle(true)}>
                <MapIcon size={16} /> Map
              </button>
            </div>
          </div>
        </div>
        {error && !modal && message}
        <div className="filters">
          <div className="search">
            <Search size={18} />
            <input
              type="search"
              aria-label="Search reports"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                flip(0);
              }}
              placeholder="Search issues or locations"
            />
          </div>
          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => {
              choose(e.target.value);
              flip(0);
            }}
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select
            aria-label="Filter by status"
            value={filter}
            onChange={(e) => {
              select(e.target.value);
              flip(0);
            }}
          >
            <option value="">All statuses</option>
            {stages.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select
            aria-label="Sort reports"
            value={sort}
            onChange={(e) => {
              order(e.target.value);
              flip(0);
            }}
          >
            <option>Newest</option>
            <option>Oldest</option>
            <option>Most votes</option>
          </select>
        </div>
        {loading ? (
          <p>Loading reports…</p>
        ) : !filtered.length ? (
          <div className="empty">
            <ClipboardList />
            <h3>
              {issues.length ? 'No matching reports' : 'No reports here yet'}
            </h3>
            {issues.length > 0 && (
              <button className="link" onClick={reset}>
                Clear filters
              </button>
            )}
          </div>
        ) : map ? (
          <>
            <small>
              {filtered.filter((i) => i.lat != null).length} of{' '}
              {filtered.length} reports have a map pin. Select a pin to see
              details.
            </small>
            <MapView items={filtered} select={open} />
          </>
        ) : (
          <>
            <section className="feed">
              {filtered.slice(start, start + 6).map((i) => {
                const Icon = icons[i.category] || Blocks;
                return (
                  <button
                    key={i._id}
                    className="row"
                    onClick={() => open(i._id)}
                  >
                    <span className="category">
                      {i.images.length ? (
                        <img src={i.images[0]} alt="" />
                      ) : (
                        <Icon />
                      )}
                    </span>
                    <span className="summary">
                      <b>{i.title}</b>
                      <span className="meta">
                        <MapPin size={14} /> {i.location} <em>·</em>{' '}
                        {i.category} <em>·</em> {date(i.createdAt)}
                      </span>
                    </span>
                    <span className={'badge s' + stages.indexOf(i.status)}>
                      {i.status}
                    </span>
                    <span className="counts">
                      <ArrowUp size={15} />
                      {i.upvotes}
                      <MessageCircle size={15} />
                      {i.commentCount}
                    </span>
                    <ChevronRight className="arrow" size={17} />
                  </button>
                );
              })}
            </section>
            <footer className="spread">
              <span>
                {start + 1}–{Math.min(start + 6, filtered.length)} of{' '}
                {filtered.length} reports
              </span>
              <div className="line">
                <button
                  className="icon"
                  aria-label="Previous page"
                  disabled={!start}
                  onClick={() => flip(start / 6 - 1)}
                >
                  <ChevronLeft />
                </button>
                <button
                  className="icon"
                  aria-label="Next page"
                  disabled={start + 6 >= filtered.length}
                  onClick={() => flip(start / 6 + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
            </footer>
          </>
        )}
      </main>
      {modal && (
        <Modal
          key={modal}
          title={
            {
              auth: 'Welcome to CivicLoop',
              report: 'Report an issue',
              details: issue?.title,
              users: 'Manage users',
              alerts: 'Notifications',
            }[modal]
          }
          close={close}
        >
          {busy && <progress aria-label="Saving" />}
          <div aria-busy={busy}>
            {modal === 'auth' && (
              <Auth
                run={run}
                done={async () => {
                  await refresh();
                  if (after === 'details')
                    setIssue((await api('/issues/' + issue._id)).issue);
                  show(after);
                  resume('');
                }}
              />
            )}
            {modal === 'report' && (
              <ReportForm
                run={run}
                categories={categories}
                done={async (i) => {
                  await refresh('My reports');
                  setIssue(i);
                  show('details');
                  reset();
                  toggle(false);
                }}
              />
            )}
            {modal === 'details' && (
              <Details
                {...{ user, issue, users, categories, update }}
                signIn={() => signIn('details')}
              />
            )}
            {modal === 'users' && (
              <Users
                current={user}
                users={users}
                categories={categories}
                save={(id, body) =>
                  run(async () => {
                    await api('/admin/users/' + id, 'PATCH', body);
                    await refresh();
                  })
                }
              />
            )}
            {modal === 'alerts' && (
              <div className="column">
                {items.length === 0 ? (
                  'No updates yet.'
                ) : (
                  <button
                    className="link"
                    onClick={() =>
                      run(async () => {
                        await api('/notifications/read', 'POST');
                        await refresh();
                      })
                    }
                  >
                    Mark all as read
                  </button>
                )}
                {items.map((n, index) => (
                  <button
                    key={index}
                    className="notice"
                    onClick={() => open(n.id)}
                  >
                    <b>
                      {n.unread ? '● ' : ''}
                      {n.label}
                    </b>
                    {n.title}
                    <small>{date(n.at)}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
          {message}
        </Modal>
      )}
    </>
  );
}
