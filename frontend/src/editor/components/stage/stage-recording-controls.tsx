import { Button } from "reactstrap";
import React from "react";
import { Dispatch } from "redux";

import { cancelRecording, finishRecording } from "../../actions/recording-actions";

interface StageRecordingControlsProps {
  dispatch: Dispatch;
}

const StageRecordingControls: React.FC<StageRecordingControlsProps> = ({ dispatch }) => {
  const onCancel = () => {
    dispatch(cancelRecording());
  };

  const onNext = () => {
    dispatch(finishRecording());
  };

  return (
    <div className="stage-controls">
      <div className="left message">
        Use the handles to expand the frame and act out what you want to happen in the picture on
        the right.
      </div>
      <div style={{ flex: 1 }} />
      <div className="right">
        <Button onClick={onCancel}>Cancel</Button>{" "}
        <Button data-tutorial-id="record-next-step" color="success" onClick={onNext}>
          <span>
            <i className="fa fa-checkmark" /> Done
          </span>
        </Button>{" "}
      </div>
    </div>
  );
};

export default StageRecordingControls;
