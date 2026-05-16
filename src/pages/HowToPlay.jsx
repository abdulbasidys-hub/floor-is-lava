import VideoBackground from '../components/VideoBackground.jsx';

const RULES = [
  { icon:'2️⃣', name:'Even Numbers',    desc:'Only jump when the number is even (2, 4, 6, 8, 10...)' },
  { icon:'🔢', name:'Odd Numbers',     desc:'Only jump when the number is odd (1, 3, 5, 7, 9...)' },
  { icon:'🔴', name:'Prime Numbers',   desc:'Only jump on primes: 2, 3, 5, 7, 11, 13, 17, 19, 23...' },
  { icon:'3️⃣', name:'Multiples of 3', desc:'Only jump on 3, 6, 9, 12, 15, 18...' },
  { icon:'4️⃣', name:'Multiples of 4', desc:'Only jump on 4, 8, 12, 16, 20, 24...' },
  { icon:'5️⃣', name:'Multiples of 5', desc:'Only jump on 5, 10, 15, 20, 25, 30...' },
  { icon:'🌀', name:'Fibonacci',       desc:'Only jump on 1, 2, 3, 5, 8, 13, 21, 34, 55, 89' },
  { icon:'🚫', name:'No 7s',           desc:'Jump on any number that does not contain the digit 7' },
  { icon:'⭐', name:'Perfect Squares', desc:'Only jump on 1, 4, 9, 16, 25, 36, 49, 64, 81, 100' },
  { icon:'📉', name:'Below 50',        desc:'Jump on any number strictly less than 50' },
];

export default function HowToPlay() {
  return (
    <div className="page-how">
      <VideoBackground overlayOpacity={0.78} />

      <div className="how-content">
        <h1 className="how-title">HOW TO PLAY 🌋</h1>

        <div className="how-section">
          <h2>The Basics</h2>
          <p>
            You are standing at the bottom of a staircase. Lava rises from below.
            You need to <strong>climb higher</strong> to survive.
          </p>
          <p>
            Each round has a <strong>random math rule</strong>.
            Numbers flash on screen one at a time.
            When a number appears that satisfies the rule, you can safely jump.
            Jump on the wrong number — you die instantly.
          </p>
          <p>
            The round ends after 90 seconds. <strong>Everyone still alive wins.</strong> There can be multiple winners.
          </p>
        </div>

        <div className="how-section">
          <h2>How to Jump</h2>
          <p>
            A number cycles on screen every 1–2 seconds. Watch whether it's marked
            <span className="inline-safe"> ✅ SAFE </span> or
            <span className="inline-unsafe"> ❌ UNSAFE</span>.
          </p>
          <ul className="how-list">
            <li>When you see a <strong>safe number</strong> — jump immediately</li>
            <li>Jumping on an <strong>unsafe number</strong> kills you instantly</li>
            <li>Not jumping is fine — you stay on your current step</li>
            <li>But if lava reaches your step and you haven't climbed — you die</li>
          </ul>
          <div className="controls-grid">
            <div className="control-key">TAP screen</div><div>Jump up one step (mobile)</div>
            <div className="control-key">SPACE / ↑</div><div>Jump up one step (desktop)</div>
            <div className="control-key">Big JUMP button</div><div>Same as tapping (desktop)</div>
          </div>
          <p style={{ marginTop: 14, color: 'rgba(255,255,255,0.5)', fontSize:'0.85rem' }}>
            There is no sideways movement. You only move up, one step at a time.
          </p>
        </div>

        <div className="how-section">
          <h2>Lava</h2>
          <p>
            Lava rises one step every 6 seconds. After 90 seconds it reaches step 15.
            You need to be <strong>ahead of the lava</strong> at all times.
            Anyone below the current lava level is killed immediately.
          </p>
        </div>

        <div className="how-section">
          <h2>Lobby & Matchmaking</h2>
          <ul className="how-list">
            <li>Up to <strong>10 players</strong> can play in a single round</li>
            <li>Press <strong>READY</strong> in the lobby to enter the next game</li>
            <li>The game starts a few seconds after the first player readies up</li>
            <li>If you don't ready up in time, the next person in queue takes your slot</li>
            <li>If fewer than 10 ready, the game still starts — even with 1 player</li>
            <li>Players return to the lobby automatically after each round</li>
          </ul>
        </div>

        <div className="how-section">
          <h2>The 10 Rules</h2>
          <div className="rules-grid">
            {RULES.map(r => (
              <div key={r.name} className="rule-card">
                <span className="rule-icon">{r.icon}</span>
                <div>
                  <strong>{r.name}</strong>
                  <div className="rule-desc">{r.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="how-section">
          <h2>Tips</h2>
          <ul className="how-list tips">
            <li>🔥 Memorise the rule at the start — you have 10 seconds before game begins</li>
            <li>🌀 Fibonacci to 100: 1, 2, 3, 5, 8, 13, 21, 34, 55, 89</li>
            <li>⭐ Perfect squares: 1, 4, 9, 16, 25, 36, 49, 64, 81, 100</li>
            <li>🔴 2 is the only even prime. 1 is never a prime.</li>
            <li>⏱️ Don't wait too long — the lava doesn't care</li>
            <li>📱 On mobile, tap anywhere on the screen to jump</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
