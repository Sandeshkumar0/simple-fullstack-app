import { useEffect, useState } from 'react'
import { listTasks, request } from './api.js'

const filters = [['all', 'All tasks'], ['open', 'Open'], ['done', 'Completed']]
const emptyMessages = {
  all: 'You have no tasks yet. Add one to get started.',
  open: 'You’re caught up. There are no open tasks.',
  done: 'Completed tasks will show up here.',
}

function TaskRow({ task, busy, update, remove }) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(task.title)
  const [pendingDone, setPendingDone] = useState(null)
  const done = pendingDone ?? task.done

  async function save(event) {
    event.preventDefault()
    if (await update(task.id, { title })) setEditing(false)
  }

  return (
    <li className="task-row">
      <label className="task-check">
        <input type="checkbox" checked={done} disabled={busy}
          aria-label={`Mark ${task.title} as ${done ? 'open' : 'completed'}`}
          onChange={async event => {
            const checked = event.target.checked
            setPendingDone(checked)
            try {
              await update(task.id, { done: checked })
            } finally {
              setPendingDone(null)
            }
          }} />
      </label>
      {editing ? (
        <form className="inline-form task-edit" onSubmit={save}>
          <input aria-label="Edit task title" value={title} onChange={event => setTitle(event.target.value)}
            maxLength={200} required />
          <button type="submit" disabled={busy || !title.trim()}>Save</button>
          <button type="button" disabled={busy} onClick={() => setEditing(false)}>Cancel</button>
        </form>
      ) : (
        <>
          <span className={done ? 'task-title done' : 'task-title'}>{task.title}</span>
          <div className="row-actions">
            <button className="text-button" type="button" disabled={busy} aria-label={`Edit ${task.title}`}
              onClick={() => { setTitle(task.title); setEditing(true) }}>Edit</button>
            <button className="text-button danger" type="button" disabled={busy} aria-label={`Delete ${task.title}`}
              onClick={() => { if (window.confirm(`Delete “${task.title}”?`)) remove(task.id) }}>Delete</button>
          </div>
        </>
      )}
    </li>
  )
}

export default function Workspace({ user, onExpired }) {
  const [filter, setFilter] = useState('all')
  const [page, setPage] = useState(null)
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [sample, setSample] = useState(null)
  const [admin, setAdmin] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    listTasks('all', null, controller.signal).then(data => {
      if (!controller.signal.aborted) setPage(data)
    }).catch(error => {
      if (controller.signal.aborted) return
      if (error.status === 401) onExpired()
      else setError(error.message)
    })
    return () => controller.abort()
  }, [onExpired])

  async function run(action) {
    if (busy) return false
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await action()
      return true
    } catch (error) {
      if (error.status === 401) onExpired()
      else setError(error.message)
      return false
    } finally {
      setBusy(false)
    }
  }

  function selectFilter(next) {
    return run(async () => {
      const data = await listTasks(next, null)
      setFilter(next)
      setPage(data)
    })
  }

  function createTask(taskTitle, afterCreate) {
    return run(async () => {
      await request('/api/tasks', { method: 'POST', body: { title: taskTitle } })
      afterCreate()
      setNotice('Task added.')
      const data = await listTasks('all', null)
      setPage(data)
      setFilter('all')
    })
  }

  function changeTask(id, method, body) {
    return run(async () => {
      await request(`/api/tasks/${id}`, { method, body })
      setNotice(method === 'DELETE' ? 'Task deleted.' : 'Task updated.')
      setPage(await listTasks(filter, null))
    })
  }

  function loadMore() {
    return run(async () => {
      const data = await listTasks(filter, page.nextCursor)
      setPage({ ...data, tasks: [...page.tasks, ...data.tasks] })
    })
  }

  const completed = page?.counts.completed ?? 0
  const total = page?.counts.total ?? 0

  return (
    <main className="workspace">
      <div className="workspace-heading">
        <div><h1>My workspace</h1><p>Plan your work and keep track of what’s done.</p></div>
        <a className="button primary" href="#new-task">＋ New task</a>
      </div>

      <section className="stats" aria-label="Task summary">
        <div className="panel stat"><span>All tasks</span><strong>{page ? total : '–'}</strong></div>
        <div className="panel stat open"><span>Open</span><strong>{page ? total - completed : '–'}</strong></div>
        <div className="panel stat complete"><span>Completed</span><strong>{page ? completed : '–'}</strong></div>
      </section>

      <div className="workspace-grid">
        <section className="panel task-panel" aria-labelledby="tasks-heading">
          <h2 id="tasks-heading">Tasks</h2>
          <form className="inline-form" onSubmit={event => {
            event.preventDefault()
            if (title.trim()) createTask(title, () => setTitle(''))
          }}>
            <label className="sr-only" htmlFor="new-task">New task title</label>
            <input id="new-task" value={title} onChange={event => setTitle(event.target.value)}
              placeholder="What needs doing?" maxLength={200} required />
            <button type="submit" className="primary" disabled={!page || busy || !title.trim()}>Add task</button>
          </form>
          <div className="filters" role="group" aria-label="Filter tasks">
            {filters.map(([value, label]) => (
              <button type="button" key={value} aria-pressed={filter === value}
                disabled={busy || !page} onClick={() => filter !== value && selectFilter(value)}>{label}</button>
            ))}
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          {notice && <p className="notice" role="status">{notice}</p>}
          {!page && (error ? <button onClick={() => selectFilter('all')} disabled={busy}>Retry loading tasks</button>
            : <p className="empty" role="status">Loading tasks…</p>)}
          {page && page.tasks.length === 0 && <p className="empty">{emptyMessages[filter]}</p>}
          {page?.tasks.length > 0 && (
            <ul className="task-list">
              {page.tasks.map(task => (
                <TaskRow key={task.id} task={task} busy={busy}
                  update={(id, fields) => changeTask(id, 'PATCH', fields)}
                  remove={id => changeTask(id, 'DELETE')} />
              ))}
            </ul>
          )}
          {page && page.nextCursor !== null && <button type="button" disabled={busy} onClick={loadMore}>Load more</button>}
        </section>

        <aside className="workspace-aside" aria-label="Workspace tools">
          <section className="panel tool-panel">
            <h2>Try an example task</h2>
            <p>Fetch a sample from JSONPlaceholder and add it to your list.</p>
            <button type="button" disabled={busy || !page} onClick={() => run(async () => {
              setSample(await request('/api/integrations/example-todo'))
            })}>Fetch example</button>
            {sample && (
              <div className="sample">
                <p>{sample.title}</p>
                <button type="button" className="text-button" disabled={busy}
                  onClick={() => createTask(sample.title, () => setSample(null))}>Add example to tasks</button>
              </div>
            )}
          </section>
          {user.role === 'admin' && (
            <section className="panel tool-panel">
              <h2>Admin overview</h2>
              <button type="button" disabled={busy} onClick={() => run(async () => {
                setAdmin(await request('/api/admin/stats'))
              })}>{admin ? 'Refresh stats' : 'Load stats'}</button>
              {admin && <p role="status">{admin.users} users · {admin.tasks} tasks</p>}
            </section>
          )}
        </aside>
      </div>
    </main>
  )
}
