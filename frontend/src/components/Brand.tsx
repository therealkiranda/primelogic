import { Link } from "react-router-dom";

export function Brand({ onClick }: { onClick?: () => void }) {
  return (
    <Link to="/" className="brand" aria-label="Prime Logic home" onClick={onClick}>
      <span className="brand-mark"><span>P</span></span>
      <span className="brand-copy"><strong>prime<span>logic</span></strong><small>INFORMATION TECHNOLOGY</small></span>
    </Link>
  );
}
