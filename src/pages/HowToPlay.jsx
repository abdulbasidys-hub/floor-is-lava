import VideoBackground from '../components/VideoBackground.jsx';

const RULES = [
  { icon:'2️⃣', name:'Even Numbers', desc:'Only stand on even-numbered platforms (2, 4, 6, 8...)' },
  { icon:'🔢', name:'Odd Numbers',  desc:'Only stand on odd-numbered platforms (1, 3, 5, 7...)' },
  { icon:'🔴', name:'Prime Numbers', desc:'Only primes: 2, 3, 5, 7, 11, 13, 17, 19, 23, 29...' },
  { icon:'3️⃣', name:'Multiples of 3', desc:'3, 6, 9, 12, 15, 18, 21...' },
  { icon:'4️⃣', name:'Multiples of 4', desc:'4, 8, 12, 16, 20, 24...' },
  { icon:'5️⃣', name:'Multiples of 5', desc:'5, 10, 15, 20, 25, 30...' },
  { icon:'🌀', name:'Fibonacci',    desc:'1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89' },
  { icon:'🚫', name:'No 7s',        desc:'Any number that does not contain the digit 7' },
  { icon:'⭐', name:'Perfect Squares', desc:'1, 4, 9, 16, 25, 36, 49, 64, 81, 100' },
  { icon:'📉', name:'Below 50',     desc:'Any number strictly less than 50' },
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
            100 platforms, numbered 1–100, arranged in a 10×10 tower.
            Each round has a <strong>random math rule</strong>. Only platforms
            that satisfy the rule are safe. Step on a wrong number — you die instantly.
          </p>
          <p>
            Lava rises from the bottom over 60 seconds. Platforms below the lava
            line are gone. Climb higher to survive.
          </p>
          <p>
            Last player standing wins.
          </p>
        </div>

        <div className="how-section">
          <h2>Movement</h2>
          <ul className="how-list">
            <li>You can jump <strong>up to 2 rows upward</strong> per move</li>
            <li>You can move <strong>1 row downward</strong> (risky!)</li>
            <li>You can move <strong>up to 3 columns sideways</strong></li>
            <li>Moving into lava = instant death</li>
            <li>Moving to an unsafe number = instant death</li>
          </ul>
          <div className="controls-grid">
            <div className="control-key">W / ↑</div><div>Move up one row</div>
            <div className="control-key">S / ↓</div><div>Move down one row</div>
            <div className="control-key">A / ←</div><div>Move left one column</div>
            <div className="control-key">D / →</div><div>Move right one column</div>
            <div className="control-key">Click</div><div>Click any platform directly</div>
          </div>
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
          <h2>Pro Tips</h2>
          <ul className="how-list tips">
            <li>🔥 Scan the rule at game start — memorise what's safe before lava rises</li>
            <li>📐 Green platforms are safe, red are instant death</li>
            <li>🧮 For primes: 2 is the only even prime, 1 is never prime</li>
            <li>🌀 Fibonacci to 100: 1, 2, 3, 5, 8, 13, 21, 34, 55, 89</li>
            <li>⭐ Perfect squares: 1, 4, 9, 16, 25, 36, 49, 64, 81, 100</li>
            <li>🏃 Don't wait — the lava rises every second</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
