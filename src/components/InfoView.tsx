import { useStore } from '../model/store';
import { APP_NAME } from '../brand';

export function InfoView() {
  const { project, setInfo } = useStore();
  const i = project.info;
  return (
    <div className="info-sheet">
      <label>
        <span>Project title</span>
        <input value={i.title} onChange={(e) => setInfo({ title: e.target.value })} />
      </label>
      <label>
        <span>Experimenter</span>
        <input value={i.experimenter} onChange={(e) => setInfo({ experimenter: e.target.value })} placeholder="Who ran the experiment" />
      </label>
      <label className="grow">
        <span>Notes</span>
        <textarea
          value={i.notes}
          onChange={(e) => setInfo({ notes: e.target.value })}
          placeholder="Protocol, reagent lot numbers, instrument settings, anything you'll want when writing the methods section."
        />
      </label>
      <p className="muted">
        {APP_NAME} keeps this project in your browser and saves a copy to your computer when you click Save. Nothing is uploaded.
      </p>
    </div>
  );
}
