const Modal = ({ open, children }) => {
  if (!open) return null;
  return (
    <div className="modal">
      <div className="modal-content">{children}</div>
    </div>
  );
};

export default Modal;
