import { SplitterHandle } from '../../ui/SplitterHandle.jsx';

export function DetailMetaRow({ label, value }) {
  if (value == null || value === '') return null;
  return (
    <div className="bb-project-art-detail__meta-row">
      <span className="bb-field-caption">{label}</span>
      <span>{value}</span>
    </div>
  );
}

export function ColumnResizeHandle(props) {
  return <SplitterHandle className="bb-project-art__splitter" {...props} />;
}
