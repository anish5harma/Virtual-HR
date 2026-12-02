import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Bell, CalendarDays, Check, CheckCircle2, ChevronDown, Circle, Clock3, Command, Headphones, LayoutDashboard, ListTodo, MessageCircle, MoreHorizontal, Plus, Search, Settings2, Sparkles, Users, Video, X } from 'lucide-react';
import './styles.css';

const api = async (path, options = {}) => {
  let response;
  try {
      response = await fetch(`${import.meta.env.VITE_API_BASE || ''}/api${path}`, { ...options, headers: { 'Content-Type': 'application/json', ...options.headers } });
  } catch {
    throw new Error('Can’t reach the HR service. In a second terminal, run: uvicorn server.main:app --reload --port 8000');
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.detail || `Request failed (${response.status}). Check that the HR service is running.`);
  return body;
};
const statuses = ['To do', 'In progress', 'Review', 'Done'];
const initials = (name = '') => name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase();
const dateLabel = (value) => new Date(value).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const dueLabel = (value) => {
  if (value === 'Today' || value === 'Tomorrow' || !value) return value || 'No due date';
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString([], { month: 'short', day: 'numeric' });
};
const todayLabel = new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase();

function App() {
  const [page, setPage] = useState('Overview');
  const [tasks, setTasks] = useState([]);
  const [interviews, setInterviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [modal, setModal] = useState(null);
  const [teammates, setTeammates] = useState(() => {
    try { return JSON.parse(localStorage.getItem('salarite-demo-teammates') || '[]'); } catch { return []; }
  });
  const [workspaceName, setWorkspaceName] = useState(() => localStorage.getItem('salarite-workspace-name') || 'Salarite Studio');
  const [adminName, setAdminName] = useState(() => localStorage.getItem('salarite-admin-name') || 'Jamie Davis');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All tasks');

  const refresh = useCallback(async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const [taskRows, interviewRows] = await Promise.all([api('/tasks'), api('/interviews')]);
      setTasks(taskRows); setInterviews(interviewRows);
    } catch (error) { setNotice(error.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { refresh(true); const timer = setInterval(() => refresh(), 10000); return () => clearInterval(timer); }, [refresh]);
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(''), 3200); return () => clearTimeout(timer); }, [notice]);
  useEffect(() => {
    const shortcut = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        document.getElementById('task-search')?.focus();
      }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);

  const counts = useMemo(() => Object.fromEntries(statuses.map((status) => [status, tasks.filter((task) => task.status === status).length])), [tasks]);
  const visibleTasks = useMemo(() => tasks.filter((task) => {
    const matchesQuery = `${task.title} ${task.candidate} ${task.owner}`.toLowerCase().includes(query.toLowerCase());
    const matchesFilter = filter === 'All tasks' || task.status === filter;
    return matchesQuery && matchesFilter;
  }), [tasks, query, filter]);
  const pending = counts['To do'] + counts['In progress'] + counts.Review;

  async function changeStatus(task, status) {
    try { const updated = await api(`/tasks/${task.id}`, { method: 'PATCH', body: JSON.stringify({ status }) }); setTasks((current) => current.map((item) => item.id === updated.id ? updated : item)); setNotice(`Task moved to ${status.toLowerCase()}`); }
    catch (error) { setNotice(error.message); }
  }

  async function submitTask(event) {
    event.preventDefault(); const data = Object.fromEntries(new FormData(event.currentTarget));
    try { const task = await api('/tasks', { method: 'POST', body: JSON.stringify(data) }); setTasks((current) => [task, ...current]); setModal(null); setNotice('Task assigned to your Virtual HR'); }
    catch (error) { setNotice(error.message); }
  }

  async function submitInterview(event) {
    event.preventDefault(); const data = Object.fromEntries(new FormData(event.currentTarget)); data.duration = Number(data.duration);
    try { const interview = await api('/interviews', { method: 'POST', body: JSON.stringify(data) }); setInterviews((current) => [...current, interview].sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))); setModal(null); setNotice(`${data.mode} interview scheduled`); }
    catch (error) { setNotice(error.message); }
  }

  function submitInvite(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const next = [...teammates, { name: data.name.trim(), email: data.email.trim(), id: crypto.randomUUID() }];
    setTeammates(next);
    localStorage.setItem('salarite-demo-teammates', JSON.stringify(next));
    setModal(null);
    setNotice(`Demo invite added for ${data.name.trim()}`);
  }

  async function removeTask(task) {
    if (!window.confirm(`Delete “${task.title}”?`)) return;
    try { await api(`/tasks/${task.id}`, { method: 'DELETE' }); setTasks((current) => current.filter((item) => item.id !== task.id)); setNotice('Task deleted'); }
    catch (error) { setNotice(error.message); }
  }

  async function removeInterview(interview) {
    if (!window.confirm(`Cancel the interview with ${interview.candidate}?`)) return;
    try { await api(`/interviews/${interview.id}`, { method: 'DELETE' }); setInterviews((current) => current.filter((item) => item.id !== interview.id)); setNotice('Interview cancelled'); }
    catch (error) { setNotice(error.message); }
  }

  function saveSettings(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setWorkspaceName(values.workspace.trim()); setAdminName(values.admin.trim());
    localStorage.setItem('salarite-workspace-name', values.workspace.trim());
    localStorage.setItem('salarite-admin-name', values.admin.trim());
    setModal(null); setNotice('Settings saved in this browser');
  }

  const taskContent = <TaskTable tasks={visibleTasks} loading={loading} onStatus={changeStatus} onDelete={removeTask} />;
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark"><Command size={17} strokeWidth={2.6} /></span><span>Salarite</span><span className="brand-badge">HR</span><button className="workspace-switch" aria-label="Switch workspace" onClick={() => setModal('workspace')}><ChevronDown size={15}/></button></div>
      <button className="workspace" onClick={() => setModal('workspace')}><div className="workspace-avatar">{workspaceName[0]}</div><div><strong>{workspaceName}</strong><small>Workspace</small></div><ChevronDown className="workspace-chevron" size={15}/></button>
      <div className="nav-label">WORKSPACE</div>
      <nav className="nav-list">
        {[['Overview', LayoutDashboard], ['Tasks', ListTodo], ['Interviews', CalendarDays], ['Candidates', Users]].map(([label, Icon]) => <button key={label} onClick={() => setPage(label)} className={`nav-item ${page === label ? 'active' : ''}`}><Icon size={17}/><span>{label}</span>{label === 'Tasks' && pending > 0 && <em>{pending}</em>}</button>)}
      </nav>
      <div className="nav-label team-label">YOUR TEAM</div>
      <div className="team-member"><span className="avatar avatar-purple">SC</span><span>Sarah Chen</span><span className="online-dot"/></div>
      <div className="team-member"><span className="avatar avatar-orange">AM</span><span>Alex Morgan</span></div>
      {teammates.map((person) => <div className="team-member" key={person.id}><span className="avatar avatar-pending">{initials(person.name)}</span><span title={person.email}>{person.name}<small>Invite pending · demo</small></span></div>)}
      <button className="invite-button" onClick={() => setModal('invite')}><Plus size={15}/> Invite a teammate</button>
      <div className="sidebar-bottom"><div className="plan-card"><div className="plan-icon"><Sparkles size={15}/></div><strong>Your HR team is on track</strong><p>Tasks are refreshing automatically so everyone stays in sync.</p><div className="plan-progress"><span/></div><small>{counts.Done || 0} completed <b>·</b> {pending} in progress</small></div><button className="nav-item settings-link" onClick={() => setModal('settings')}><Settings2 size={17}/> Settings</button><button className="profile profile-button" onClick={() => setModal('profile')}><span className="avatar avatar-dark">{initials(adminName)}</span><span className="profile-copy"><strong>{adminName}</strong><small>Workspace admin</small></span><MoreHorizontal size={19}/></button></div>
    </aside>

    <main className="main-area">
      <header className="topbar"><div className="breadcrumbs">Workspace <span>/</span> <strong>{page}</strong></div><div className="top-actions"><div className="live-indicator"><span/> Live sync</div><button className="icon-button" aria-label="Notifications" onClick={() => setModal('notifications')}><Bell size={17}/><i/></button><span className="top-divider"/><button className="help-button" onClick={() => setModal('help')}>?</button></div></header>

      {page === 'Overview' && <div className="page-content">
        <div className="greeting-row"><div><div className="eyebrow"><span className="eyebrow-dot"/> {todayLabel}</div><h1>Good morning, Jamie <span className="wave">✳</span></h1><p className="subtitle">Here’s what’s happening with your hiring team today.</p></div><div className="header-buttons"><button className="button secondary-button" onClick={() => setModal('interview')}><CalendarDays size={16}/> Schedule interview</button><button className="button primary-button" onClick={() => setModal('task')}><Plus size={17}/> Assign a task</button></div></div>

        <div className="metrics-grid"><Metric icon={<ListTodo size={18}/>} label="Open tasks" value={pending} trend="Across your team" tint="lavender"/><Metric icon={<CheckCircle2 size={18}/>} label="Completed" value={counts.Done || 0} trend="All time" tint="mint"/><Metric icon={<CalendarDays size={18}/>} label="Interviews" value={interviews.length} trend="Scheduled" tint="peach"/><Metric icon={<Activity size={18}/>} label="Team activity" value="Live" trend="Updated just now" tint="blue" live/></div>

        <section className="panel task-panel"><div className="panel-heading"><div><div className="section-title-row"><h2>Task board</h2><span className="count-pill">{pending} active</span></div><p>Keep an eye on what your Virtual HR team is working on.</p></div><button className="text-button" onClick={() => setPage('Tasks')}>View all tasks <ArrowRight size={15}/></button></div><div className="toolbar"><div className="filter-tabs">{['All tasks', 'To do', 'In progress', 'Review', 'Done'].map((item) => <button key={item} onClick={() => setFilter(item)} className={filter === item ? 'selected' : ''}>{item}{item === 'All tasks' && <span>{tasks.length}</span>}</button>)}</div><div className="search-box"><Search size={15}/><input id="task-search" placeholder="Search tasks" value={query} onChange={(event) => setQuery(event.target.value)}/><kbd>⌘ K</kbd></div></div>{taskContent}</section>

        <div className="lower-grid"><section className="panel interview-panel"><div className="panel-heading compact-heading"><div><h2>Upcoming interviews</h2><p>Your next conversations with candidates.</p></div><button className="icon-button subtle-icon" onClick={() => setModal('interview')} aria-label="Add interview"><Plus size={17}/></button></div>{interviews.length ? <div className="interview-list">{interviews.slice(0, 3).map((interview) => <InterviewRow key={interview.id} interview={interview} onDelete={removeInterview}/>)}</div> : <Empty label="No interviews scheduled yet" action="Schedule one" onClick={() => setModal('interview')}/>}</section>
          <section className="panel activity-panel"><div className="panel-heading compact-heading"><div><h2>Team activity</h2><p>Work moving forward, in real time.</p></div><span className="activity-live"><i/> LIVE</span></div><div className="activity-feed"><div className="activity-entry"><span className="activity-avatar avatar-purple">SC</span><div><p><strong>Sarah Chen</strong> is reviewing applicants for <b>Product Designer</b></p><small>Task in progress <span>·</span> Just now</small></div></div><div className="activity-entry"><span className="activity-avatar avatar-orange">AM</span><div><p><strong>Alex Morgan</strong> completed <b>Prepare interview scorecards</b></p><small>Task completed <span>·</span> 1 hour ago</small></div></div><div className="activity-entry"><span className="activity-avatar system-avatar"><Sparkles size={14}/></span><div><p>Your Virtual HR workspace is <b>ready for the day</b></p><small>All systems operational <span>·</span> Today</small></div></div></div><button className="activity-footer" onClick={() => setPage('Tasks')}>View task activity <ArrowRight size={14}/></button></section></div>
      </div>}

      {page === 'Tasks' && <div className="page-content secondary-page"><div className="greeting-row"><div><div className="eyebrow"><span className="eyebrow-dot"/> WORKSPACE</div><h1>Tasks</h1><p className="subtitle">Assign work and follow progress across your team.</p></div><button className="button primary-button" onClick={() => setModal('task')}><Plus size={17}/> Assign a task</button></div><section className="panel task-panel"><div className="toolbar standalone-toolbar"><div className="filter-tabs">{['All tasks', ...statuses].map((item) => <button key={item} onClick={() => setFilter(item)} className={filter === item ? 'selected' : ''}>{item}{item === 'All tasks' && <span>{tasks.length}</span>}</button>)}</div><div className="search-box"><Search size={15}/><input placeholder="Search tasks" value={query} onChange={(event) => setQuery(event.target.value)}/></div></div>{taskContent}</section></div>}

      {page === 'Interviews' && <div className="page-content secondary-page"><div className="greeting-row"><div><div className="eyebrow"><span className="eyebrow-dot"/> HIRING</div><h1>Interviews</h1><p className="subtitle">Plan candidate conversations across Voice, Video, or Chat.</p></div><button className="button primary-button" onClick={() => setModal('interview')}><Plus size={17}/> Schedule interview</button></div><section className="panel interview-page-panel"><div className="panel-heading"><div><h2>Scheduled conversations</h2><p>Your interview calendar at a glance.</p></div><span className="count-pill">{interviews.length} scheduled</span></div>{interviews.length ? <div className="interview-list">{interviews.map((interview) => <InterviewRow key={interview.id} interview={interview} expanded onDelete={removeInterview}/>)}</div> : <Empty label="No interviews scheduled yet" action="Schedule an interview" onClick={() => setModal('interview')}/>}</section><div className="calling-note"><Sparkles size={17}/><span><b>Calling placeholder</b> — Voice, Video, and Chat modes are ready to connect to your preferred interview provider.</span></div></div>}

      {page === 'Candidates' && <div className="page-content secondary-page"><div className="greeting-row"><div><div className="eyebrow"><span className="eyebrow-dot"/> HIRING</div><h1>Candidates</h1><p className="subtitle">Candidates gathered from your task and interview records.</p></div><button className="button primary-button" onClick={() => setModal('interview')}><Plus size={17}/> Schedule interview</button></div><section className="panel candidate-panel"><CandidateList tasks={tasks} interviews={interviews}/></section></div>}
    </main>

    {modal && <Modal title={modal === 'task' ? 'Assign a task' : modal === 'interview' ? 'Schedule an interview' : modal === 'invite' ? 'Invite a teammate' : ({settings:'Settings',profile:'Profile',workspace:'Workspace',notifications:'Notifications',help:'Help'})[modal]} subtitle={modal === 'task' ? 'Give your Virtual HR team a clear next step.' : modal === 'interview' ? 'Add a candidate conversation to your schedule.' : modal === 'invite' ? 'Add a teammate to this demo workspace.' : 'Salarite Virtual HR demo'} onClose={() => setModal(null)}><form onSubmit={modal === 'task' ? submitTask : modal === 'interview' ? submitInterview : modal === 'invite' ? submitInvite : modal === 'settings' ? saveSettings : (event) => event.preventDefault()} className="form-grid">
      {modal === 'settings' ? <><label className="full-field">Workspace name<input name="workspace" defaultValue={workspaceName} required/></label><label className="full-field">Your display name<input name="admin" defaultValue={adminName} required/></label><div className="invite-demo-note full-field">These settings are saved in this browser.</div></> : modal === 'invite' ? <><label className="full-field">Full name<input name="name" placeholder="e.g. Taylor Brooks" required minLength="2" autoFocus/></label><label className="full-field">Work email<input name="email" type="email" placeholder="taylor@company.com" required/></label><div className="invite-demo-note full-field">This prototype adds the teammate to this browser only. It does not send an email invitation.</div></> : modal === 'task' ? <><label className="full-field">Task name<input name="title" placeholder="e.g. Review product designer applicants" required minLength="2" autoFocus/></label><label>Candidate or role<input name="candidate" placeholder="e.g. Product Designer" required/></label><label>Assign to<select name="owner"><option>Sarah Chen</option><option>Alex Morgan</option></select></label><label>Priority<select name="priority"><option>Normal</option><option>High</option><option>Urgent</option><option>Low</option></select></label><label>Due date<input name="due_date" type="date" defaultValue={new Date().toISOString().slice(0, 10)}/></label></> : modal === 'interview' ? <><label>Candidate name<input name="candidate" placeholder="e.g. Jordan Lee" required autoFocus/></label><label>Role<input name="role" placeholder="e.g. Product Designer" required/></label><label>Interview mode<select name="mode"><option>Video</option><option>Voice</option><option>Chat</option></select></label><label>Duration<select name="duration"><option value="30">30 minutes</option><option value="15">15 minutes</option><option value="45">45 minutes</option><option value="60">60 minutes</option></select></label><label>Interviewer<select name="interviewer"><option>Sarah Chen</option><option>Alex Morgan</option><option>Jamie Davis</option></select></label><label>Date &amp; time<input name="scheduled_at" type="datetime-local" required defaultValue={new Date(Date.now() + 86400000).toISOString().slice(0, 16)}/></label><label className="full-field">Notes <span className="optional">Optional</span><textarea name="notes" rows="2" placeholder="Topics to cover or a meeting link"/></label></> : <div className="full-field info-panel">{modal === 'profile' ? <><strong>{adminName}</strong><p>Workspace administrator · Demo profile</p><button type="button" className="button secondary-button" onClick={() => { setTeammates([]); localStorage.removeItem('salarite-demo-teammates'); setModal(null); setNotice('Demo teammate list cleared'); }}>Clear demo invites</button></> : modal === 'workspace' ? <><strong>{workspaceName}</strong><p>This is the only workspace in this demo.</p></> : modal === 'notifications' ? <><strong>Workspace updates</strong><p>{tasks.length} tasks and {interviews.length} interviews are currently loaded. Changes refresh automatically every 10 seconds.</p></> : <><strong>Virtual HR dashboard help</strong><p>Use Tasks to assign work and update status. Use Interviews to schedule Voice, Video, or Chat placeholders. Start the FastAPI service for data actions.</p></>}</div>}
      <div className="form-footer">{['task','interview','invite','settings'].includes(modal) && <button type="button" className="button secondary-button" onClick={() => setModal(null)}>Cancel</button>}<button type={['task','interview','invite','settings'].includes(modal) ? 'submit' : 'button'} className={['task','interview','invite','settings'].includes(modal) ? 'button primary-button' : 'button secondary-button'} onClick={() => !['task','interview','invite','settings'].includes(modal) && setModal(null)}>{modal === 'task' ? <><Plus size={15}/> Assign task</> : modal === 'interview' ? <><CalendarDays size={15}/> Schedule interview</> : modal === 'invite' ? <><Plus size={15}/> Add teammate</> : modal === 'settings' ? 'Save settings' : 'Close'}</button></div>
    </form></Modal>}
    {notice && <div className="toast"><Check size={15}/>{notice}<button onClick={() => setNotice('')} aria-label="Dismiss"><X size={14}/></button></div>}
  </div>;
}

function Metric({ icon, label, value, trend, tint, live }) { return <div className="metric-card"><span className={`metric-icon ${tint}`}>{icon}</span><span className="metric-more"><MoreHorizontal size={18}/></span><div className="metric-label">{label}</div><div className="metric-value">{value}{live && <span className="metric-live-dot"/>}</div><div className="metric-trend">{label === 'Open tasks' ? <ArrowUpRight size={13}/> : label === 'Completed' ? <ArrowUpRight size={13}/> : label === 'Interviews' ? <ArrowDownRight size={13}/> : <span className="metric-spark">✳</span>} {trend}</div></div>; }

function TaskTable({ tasks, loading, onStatus, onDelete }) {
  if (loading) return <div className="table-empty"><span className="spinner"/> Loading your team's tasks…</div>;
  if (!tasks.length) return <div className="table-empty"><span className="empty-check"><CheckCircle2 size={21}/></span><strong>Nothing on the board</strong><span>Assign a task or adjust your search to get started.</span></div>;
  return <div className="table-wrap"><table><thead><tr><th>TASK</th><th>ASSIGNEE</th><th>PRIORITY</th><th>DUE DATE</th><th>STATUS</th><th/></tr></thead><tbody>{tasks.slice(0, 8).map((task) => <tr key={task.id}><td><div className="task-name"><span className={`task-check ${task.status === 'Done' ? 'checked' : ''}`}>{task.status === 'Done' && <Check size={11}/>}</span><span><strong>{task.title}</strong><small>{task.candidate}</small></span></div></td><td><div className="assignee"><span className={`avatar ${task.owner === 'Alex Morgan' ? 'avatar-orange' : 'avatar-purple'}`}>{initials(task.owner)}</span>{task.owner}</div></td><td><Priority value={task.priority}/></td><td className="due-date"><Clock3 size={13}/>{dueLabel(task.due_date)}</td><td><select aria-label={`Change status for ${task.title}`} className={`status-select status-${task.status.toLowerCase().replace(' ', '-')}`} value={task.status} onChange={(event) => onStatus(task, event.target.value)}>{statuses.map((status) => <option key={status}>{status}</option>)}</select></td><td><button className="row-more" aria-label={`Delete ${task.title}`} title="Delete task" onClick={() => onDelete(task)}><X size={15}/></button></td></tr>)}</tbody></table></div>;
}

function Priority({ value }) { return <span className={`priority priority-${value.toLowerCase()}`}><i/>{value}</span>; }

function InterviewRow({ interview, expanded, onDelete }) { const modeIcon = interview.mode === 'Video' ? <Video size={15}/> : interview.mode === 'Voice' ? <Headphones size={15}/> : <MessageCircle size={15}/>; return <div className={`interview-row ${expanded ? 'interview-expanded' : ''}`}><div className={`mode-icon mode-${interview.mode.toLowerCase()}`}>{modeIcon}</div><div className="interview-copy"><strong>{interview.candidate}</strong><span>{interview.role}</span>{expanded && interview.notes && <small>{interview.notes}</small>}</div><span className="mode-chip">{interview.mode}</span><div className="interview-time"><strong>{dateLabel(interview.scheduled_at)}</strong><span>{interview.duration} min <span>·</span> {interview.interviewer}</span></div><button className="row-more" aria-label={`Cancel interview with ${interview.candidate}`} title="Cancel interview" onClick={() => onDelete?.(interview)}><X size={15}/></button></div>; }

function CandidateList({ tasks, interviews }) {
  const records = new Map();
  [...tasks.map((item) => ({ name: item.candidate, role: item.candidate, status: item.status, kind: 'Task' })), ...interviews.map((item) => ({ name: item.candidate, role: item.role, status: 'Interview scheduled', kind: item.mode }))].forEach((item) => {
    if (!item.name) return;
    const existing = records.get(item.name.toLowerCase()) || { ...item, activity: [] };
    existing.activity.push(`${item.kind}: ${item.status}`);
    if (item.role) existing.role = item.role;
    records.set(item.name.toLowerCase(), existing);
  });
  const rows = [...records.values()];
  if (!rows.length) return <div className="empty-interviews"><Users size={22}/><strong>No candidates yet</strong><span>Create a task or schedule an interview to add candidates.</span></div>;
  return <div className="table-wrap"><table><thead><tr><th>CANDIDATE</th><th>ROLE</th><th>ACTIVITY</th></tr></thead><tbody>{rows.map((row) => <tr key={row.name}><td><div className="assignee"><span className="avatar avatar-purple">{initials(row.name)}</span>{row.name}</div></td><td>{row.role}</td><td>{row.activity.join(' · ')}</td></tr>)}</tbody></table></div>;
}

function Empty({ label, action, onClick }) { return <div className="empty-interviews"><CalendarDays size={21}/><strong>{label}</strong><button onClick={onClick}>{action} <ArrowRight size={14}/></button></div>; }

function Modal({ title, subtitle, onClose, children }) { useEffect(() => { const onKey = (event) => event.key === 'Escape' && onClose(); document.addEventListener('keydown', onKey); document.body.style.overflow = 'hidden'; return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; }; }, [onClose]); return <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-heading"><div><span className="modal-kicker"><Sparkles size={13}/> VIRTUAL HR</span><h2 id="modal-title">{title}</h2><p>{subtitle}</p></div><button className="icon-button" onClick={onClose} aria-label="Close"><X size={17}/></button></div>{children}</section></div>; }

createRoot(document.getElementById('root')).render(<App/>);
