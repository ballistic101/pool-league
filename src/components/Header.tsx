import { Link } from 'react-router-dom';
import "./Header.css";

function Header() {
  return (
    <header className="header">
      <Link to="/" aria-label="Pool League home">
        <h1>Pool League</h1>
      </Link>
      <span className="header-caption">League night scorekeeper</span>
    </header>
  );
}

export default Header;
