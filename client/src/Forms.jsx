import { useEffect, useRef, useState } from 'react';
import { X, MapPin, Camera, ArrowRight } from 'lucide-react';
import MapView from './MapView';
import { api, date, stages } from './api';

export function Modal({ title, close, children }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} onCancel={close} aria-label={title}>
      <div className="heading">
        <h2>{title}</h2>
        <button className="icon" aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Auth({ done, run }) {
  const [register, set] = useState(false);
  return (
    <form
      className="column"
      onSubmit={(e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.currentTarget));
        run(async () =>
          done(
            (
              await api(
                register ? '/auth/register' : '/auth/login',
                'POST',
                data,
              )
            ).user,
          ),
        );
      }}
    >
      {register && (
        <label>
          Name
          <input
            name="name"
            autoComplete="name"
            required
            minLength={2}
            maxLength={60}
          />
        </label>
      )}
      <label>
        Email
        <input type="email" name="email" autoComplete="email" required />
      </label>
      <label>
        Password
        <input
          type="password"
          name="password"
          autoComplete={register ? 'new-password' : 'current-password'}
          placeholder="At least 8 characters"
          required
          minLength={8}
          maxLength={72}
        />
      </label>
      <button className="primary">
        {register ? 'Create account' : 'Sign in'} <ArrowRight size={18} />
      </button>
      <button type="button" className="link" onClick={() => set(!register)}>
        {register
          ? 'Already registered? Sign in'
          : 'New here? Create an account'}
      </button>
    </form>
  );
}

export function ReportForm({ categories, done, run }) {
  const [point, pin] = useState(null),
    [photos, setPhotos] = useState([]);
  useEffect(
    () => () => photos.forEach((url) => URL.revokeObjectURL(url)),
    [photos],
  );
  function submit(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    if (point) {
      data.set('lat', point[0]);
      data.set('lng', point[1]);
    }
    run(async () => done((await api('/issues', 'POST', data)).issue));
  }
  return (
    <form className="column" onSubmit={submit}>
      <label>
        Issue title
        <input
          name="title"
          minLength={5}
          maxLength={100}
          placeholder="Pothole near the bus stop"
          required
        />
      </label>
      <label>
        Category
        <select name="category">
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        Description
        <textarea
          name="description"
          rows={3}
          minLength={10}
          maxLength={1000}
          placeholder="What happened and who is affected?"
          required
        />
      </label>
      <label>
        Location
        <input
          name="location"
          placeholder="Area, street or public landmark"
          minLength={3}
          maxLength={200}
          required
        />
      </label>
      <div>
        <div className="spread">
          <b>Pin on map (optional)</b>
          {point && (
            <button type="button" className="link" onClick={() => pin(null)}>
              Clear pin
            </button>
          )}
        </div>
        <MapView point={point} onPin={pin} />
        <small>
          {point
            ? point.join(', ')
            : 'Tap a public location on the map to mark it.'}
        </small>
      </div>
      <label>
        <span className="line">
          <Camera size={17} /> Photos (optional)
        </span>
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          name="image"
          onChange={(e) => {
            const files = Array.from(e.target.files);
            const invalid =
              files.length > 3 || files.some((f) => f.size > 5242880);
            e.target.setCustomValidity(
              invalid ? 'Choose up to 3 photos of 5 MB each.' : '',
            );
            e.target.reportValidity();
            setPhotos(invalid ? [] : files.map((f) => URL.createObjectURL(f)));
          }}
        />
        <small>Up to 3 JPG, PNG or WebP images, 5 MB each.</small>
      </label>
      {photos.length > 0 && (
        <div className="photos">
          {photos.map((url) => (
            <img key={url} src={url} alt="Preview" />
          ))}
        </div>
      )}
      <small>
        Reports and photos are public. Leave out personal details and private
        addresses.
      </small>
      <button className="primary">
        Submit report <ArrowRight size={18} />
      </button>
    </form>
  );
}
export function Details({ issue: i, user, users, categories, update, signIn }) {
  const admin = user?.role === 'admin',
    next = stages[stages.indexOf(i.status) + 1];
  const officers = users.filter(
    (u) => u.role === 'officer' && u.department === i.department,
  );
  return (
    <div className="column detail">
      <div className="line">
        <span className={'badge s' + stages.indexOf(i.status)}>{i.status}</span>
        {i.category} · {date(i.createdAt)}
      </div>
      <div className="line">
        <MapPin size={16} />
        {i.location}
      </div>
      <p>{i.description}</p>
      {i.images.length > 0 && (
        <div className="photos">
          {i.images.map((url) => (
            <a key={url} href={url} target="_blank" rel="noreferrer">
              <img src={url} alt={i.title} />
            </a>
          ))}
        </div>
      )}
      {i.lat != null && (
        <a
          href={
            'https://www.openstreetmap.org/?mlat=' +
            i.lat +
            '&mlon=' +
            i.lng +
            '#map=17/' +
            i.lat +
            '/' +
            i.lng
          }
          target="_blank"
          rel="noreferrer"
        >
          View pinned location ↗
        </a>
      )}
      <button
        className="outline"
        onClick={() => (user ? update('vote') : signIn())}
      >
        {i.voted ? 'Remove my vote' : 'Me too'} · {i.upvotes}
      </button>
      <div className="inset column">
        <strong>
          {i.department} department · {i.assignee || 'Unassigned'}
        </strong>
        {i.canManage && (
          <>
            {!i.assignee && next && (
              <button className="outline" onClick={() => update('claim')}>
                Claim report
              </button>
            )}
            {(admin || i.assignedToMe) && next && (
              <button
                className="primary"
                onClick={() => update('status', { status: next })}
              >
                Mark {next}
              </button>
            )}
            {admin && !next && (
              <button
                className="outline"
                onClick={() => update('status', { status: 'Reported' })}
              >
                Reopen report
              </button>
            )}
            {admin && (
              <>
                <label>
                  Route to department
                  <select
                    value={i.department}
                    onChange={(e) =>
                      update('route', { department: e.target.value })
                    }
                  >
                    {categories.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                {next && (
                  <label>
                    Assign officer
                    <select
                      value=""
                      disabled={!officers.length}
                      onChange={(e) => update('assign', { id: e.target.value })}
                    >
                      <option disabled value="">
                        {officers.length
                          ? 'Choose officer'
                          : 'No officers in this department'}
                      </option>
                      {officers.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </>
            )}
          </>
        )}
      </div>
      <h3>Activity</h3>
      {i.history.map((e, n) => (
        <div key={n} className="activity">
          <b>{e.label}</b> · {e.by}
          <small>{date(e.at)}</small>
        </div>
      ))}
      <h3>Comments ({i.comments.length})</h3>
      {i.comments.map((c, n) => (
        <div className="inset" key={n}>
          <b>{c.by}</b> · {date(c.at)}
          <p>{c.text}</p>
        </div>
      ))}
      {user ? (
        <form
          className="column"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            update('comment', { text: form.elements.comment.value }, () =>
              form.reset(),
            );
          }}
        >
          <textarea
            required
            maxLength={600}
            placeholder="Add a public comment"
            aria-label="Comment"
            name="comment"
          />
          <button className="primary">Post comment</button>
        </form>
      ) : (
        <button className="outline" onClick={signIn}>
          Sign in to comment
        </button>
      )}
    </div>
  );
}
export function Users({ users, categories, current, save }) {
  return (
    <div className="column">
      {users.map((u) => (
        <form
          key={u.id + u.role + u.department}
          className="inset column"
          onSubmit={(e) => {
            e.preventDefault();
            const value = e.currentTarget.elements.access.value;
            save(
              u.id,
              categories.includes(value)
                ? { role: 'officer', department: value }
                : { role: value },
            );
          }}
        >
          <div>
            <b>{u.name}</b>
            <small>{u.email}</small>
          </div>
          {u.id === current.id ? (
            'Administrator · You'
          ) : (
            <div className="line">
              <select
                aria-label={'Role for ' + u.name}
                name="access"
                defaultValue={u.department || u.role}
              >
                <option value="citizen">Citizen</option>
                <option value="admin">Administrator</option>
                {categories.map((c) => (
                  <option value={c} key={c}>
                    Officer · {c}
                  </option>
                ))}
              </select>
              <button className="primary">Save</button>
            </div>
          )}
        </form>
      ))}
    </div>
  );
}
