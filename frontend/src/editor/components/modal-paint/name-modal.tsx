import { Button, Modal, ModalBody, ModalFooter, ModalHeader } from "reactstrap";
import React, { useEffect, useRef, useState } from "react";
import { AUTOFOCUS_TEXT_FIELDS } from "../../../hooks/useFullscreen";

interface NameModalProps {
  isOpen: boolean;
  proposedName: string;
  isGenerating: boolean;
  onSave: (name: string) => void;
  onCancel: () => void;
}

const NameModal: React.FC<NameModalProps> = ({
  isOpen,
  proposedName,
  isGenerating,
  onSave,
  onCancel,
}) => {
  const [name, setName] = useState("");
  // Set once the user types into the field. The proposed name often arrives a
  // few seconds after the dialog opens, and it must never replace their text.
  const [typed, setTyped] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTyped(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!typed) {
      setName(proposedName);
    }
  }, [proposedName, typed]);

  // Select the proposed name once it arrives so it's easy to type over
  useEffect(() => {
    if (isOpen && !isGenerating && !typed && AUTOFOCUS_TEXT_FIELDS) {
      const id = setTimeout(() => inputRef.current?.select(), 320);
      return () => clearTimeout(id);
    }
  }, [isOpen, isGenerating, typed]);

  return (
    // The field takes focus as soon as the dialog opens, so a name typed
    // while the proposal is still loading goes into it.
    <Modal isOpen={isOpen} toggle={onCancel} zIndex={1060} autoFocus={!AUTOFOCUS_TEXT_FIELDS}>
      <ModalHeader toggle={onCancel}>Name your sprite</ModalHeader>
      <ModalBody>
        <p>What should we call this sprite?</p>
        <input
          ref={inputRef}
          type="text"
          className="form-control"
          placeholder={isGenerating ? "Thinking of a name..." : "Sprite name"}
          value={name}
          autoFocus={AUTOFOCUS_TEXT_FIELDS}
          onChange={(e) => {
            setTyped(true);
            setName(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && name.trim()) {
              onSave(name.trim());
            }
          }}
        />
      </ModalBody>
      <ModalFooter>
        <Button onClick={onCancel}>Back to Painting</Button>
        <Button color="primary" onClick={() => onSave(name.trim())} disabled={!name.trim()}>
          {isGenerating && !typed && (
            <i className="fa fa-spinner fa-spin" style={{ marginRight: 6 }} />
          )}
          Save
        </Button>
      </ModalFooter>
    </Modal>
  );
};

export default NameModal;
