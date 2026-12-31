import Icon from "./Icon.jsx";

/** A clearly marked "choose one or more" section: every option is a tile with a tick when it is on. */
export default function KindPicker({ title, kinds, selected, onToggle, onReset, resetLabel = "Clear" }) {
  return (
    <section className="kind-picker" aria-label={title}>
      <div className="kind-head">
        <h2>{title}</h2>
        <span className="small muted">{selected.length ? `${selected.length} selected` : "Choose one or more"}</span>
        {onReset && selected.length > 1 && <button type="button" className="link-btn" onClick={onReset}>{resetLabel}</button>}
      </div>
      <div className="kind-grid" role="group" aria-label={`${title} (choose one or more)`}>
        {kinds.map((k) => {
          const on = selected.includes(k.key);
          return (
            <button key={k.key} type="button" className={`kind-tile ${on ? "active" : ""}`} aria-pressed={on} onClick={() => onToggle(k.key)}>
              <Icon name={k.icon} size={20} />
              <span>{k.label}</span>
              {on && <i><Icon name="check" size={11} /></i>}
            </button>
          );
        })}
      </div>
    </section>
  );
}
