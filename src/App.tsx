import { Routes, Route } from 'react-router-dom';
import Header from './components/Header';
import Footer from './components/Footer';
import Main from './routes/main/Main';
import PlayerSetup from './routes/players/PlayerSetup';
import LeagueNightPage from './routes/league-night/LeagueNightPage';
import ScoresheetPage from './routes/scoresheet/ScoresheetPage';
import NoMatch from './routes/no-match/NoMatch';
import './App.css';

function App() {
  return (
    <>
      <Header />
      <Routes>
        <Route path="/" element={<Main />} />
        <Route path="/players" element={<PlayerSetup />} />
        <Route path="/league_night" element={<LeagueNightPage />} />
        <Route path="/scoresheet" element={<ScoresheetPage />} />
        <Route path="*" element={<NoMatch />} />
      </Routes>
      <Footer />
    </>
  );
}

export default App;
