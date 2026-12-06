import { ButtonDropdown, DropdownItem, DropdownMenu, DropdownToggle } from "reactstrap";
import { useState } from "react";
import { connect } from "react-redux";

import { EditorState, World } from "../../../types";
import { getStages, getStagesListForWorld } from "../../utils/selectors";

const StagePicker = (props: {
  onChange: (e: { target: { value: string } }) => void;
  disabled: boolean;
  /** Show just the level's name, like the other read-only values. */
  readonly?: boolean;
  value: string;
  stages: World["stages"];
}) => {
  const { stages, disabled, readonly, value, onChange } = props;
  const [open, setOpen] = useState(false);

  if (readonly) {
    return <div className="value">{stages[value] ? stages[value].name : "None"}</div>;
  }

  return (
    <ButtonDropdown size="sm" disabled={disabled} isOpen={open} toggle={() => setOpen(!open)}>
      <DropdownToggle caret>{stages[value] ? stages[value].name : "None"}</DropdownToggle>
      {/* Render the menu in <body> so the scrolling rule panels don't clip it to one item. */}
      <DropdownMenu container="body">
        {getStagesListForWorld({ stages }).map((s) => (
          <DropdownItem onClick={() => onChange({ target: { value: s.id } })} key={s.id}>
            {s.name}
          </DropdownItem>
        ))}
      </DropdownMenu>
    </ButtonDropdown>
  );
};

function mapStateToProps(state: EditorState) {
  return {
    stages: getStages(state),
  };
}

export default connect(mapStateToProps)(StagePicker);
