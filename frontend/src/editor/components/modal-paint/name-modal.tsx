import { Button, Modal, ModalBody, ModalFooter, ModalHeader } from "reactstrap";
import React, { useEffect, useRef } from "react";
import { AUTOFOCUS_TEXT_FIELDS } from "../../../hooks/useFullscreen";

interface NameModalProps {
  isOpen: boolean;
  name: string;
  isGenerating: boolean;
  onChange: (name: string) => void;
  onSave: (name: string) => void;
  onCancel: () => void;
}

const NameModal: React.FC<NameModalProps> = ({
  isOpen,
  name,
  isGenerating,
  onChange,
  onSave,
  onCancel,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  // The last text typed into the field. Any other name (a suggestion) is
  // selected when it appears so it's easy to type over.
  const typedName = useRef("");

  useEffect(() => {
    // An empty field (cleared after the last sprite was saved) has no typing.
    if (!name) typedName.current = "";
    if (isOpen && name && name !== typedName.current && AUTOFOCUS_TEXT_FIELDS) {
      const id = setTimeout(() => inputRef.current?.select(), 320);
      return () => clearTimeout(id);
    }
  }, [isOpen, name]);

  return (
    // The field takes focus as soon as the dialog opens, so a name can be
    // typed while the suggestion is still loading.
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
            typedName.current = e.target.value;
            onChange(e.target.value);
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
          Save
        </Button>
      </ModalFooter>
    </Modal>
  );
};

export default NameModal;
