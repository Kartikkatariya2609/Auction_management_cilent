import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

const WonItems = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const API_BASE = process.env.REACT_APP_API_BASE || `http://${window.location.hostname}:5000`;
  const [won, setWon] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const userId = localStorage.getItem('userId');
    if (!userId) { navigate('/login'); return; }
    const load = async () => {
      try {
        // Strategy: get all items, for each ended item check summary winner
        const res = await fetch(`${API_BASE}/items`);
        const items = await res.json();
        const ended = (Array.isArray(items) ? items : []).filter(it => it.biddingEndTime && new Date(it.biddingEndTime) <= new Date());
        const summaries = await Promise.all(
          ended.map(async it => {
            try {
              const sRes = await fetch(`${API_BASE}/api/bid-now/summary/${it._id}`);
              const s = await sRes.json();
              return { item: it, summary: s };
            } catch { return null; }
          })
        );
        const mine = summaries
          .filter(Boolean)
          .filter(x => x.summary?.winner?._id === userId);

        // For each won item, check final payment status and prepare final payment URL if pending
        const withPayment = await Promise.all(
          mine.map(async x => {
            let finalPaid = false;
            let finalSessionUrl = '';
            let paymentUID = '';
            try {
              const hRes = await fetch(`${API_BASE}/api/payments/history/${x.item._id}?userId=${userId}`);
              const hist = await hRes.json();
              const final = Array.isArray(hist?.finals) ? hist.finals.find(f => f.type === 'final') : null;
              if (final && final.status === 'paid') {
                finalPaid = true;
                paymentUID = final.paymentIntentId || final.sessionId || '';
              } else {
                // compute pending amount (winning bid - already paid token)
                const token = Array.isArray(hist?.tokens) ? hist.tokens.find(t => t.status === 'paid') : null;
                const winning = Number(x.summary?.highestBid || x.item.price || 0);
                const tokenDollars = token ? (Number(token.amount || 0) / 100) : 0;
                const pending = Math.max(0, winning - tokenDollars);
                if (pending > 0) {
                  const fRes = await fetch(`${API_BASE}/api/payments/final-session`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ itemId: x.item._id, userId, pendingAmount: pending })
                  });
                  if (fRes.ok) {
                    const fJson = await fRes.json();
                    finalSessionUrl = fJson.url || (fJson.id ? `https://checkout.stripe.com/pay/${fJson.id}` : '');
                  }
                }
              }
            } catch {}
            return { ...x, finalPaid, finalSessionUrl, paymentUID };
          })
        );

        setWon(withPayment.map(x => ({
          item: x.item,
          highest: x.summary?.highestBid,
          finalPaid: x.finalPaid,
          finalSessionUrl: x.finalSessionUrl,
          paymentUID: x.paymentUID,
        })));
      } catch (e) {
        setError('Failed to load won items');
      } finally {
        setLoading(false);
      }
    };
    const q = new URLSearchParams(location.search);
    const finalOk = q.get('final') === 'success';
    const sessionId = q.get('session_id');
    if (finalOk && sessionId) {
      // Confirm final payment and then reload list
      fetch(`${API_BASE}/api/payments/final-confirm?session_id=${encodeURIComponent(sessionId)}`)
        .catch(() => {})
        .finally(() => {
          // Clean URL
          window.history.replaceState({}, '', window.location.pathname);
          load();
        });
    } else {
      load();
    }
  }, [API_BASE, navigate, location.search]);

  if (loading) return <div style={{ padding: 20 }}>Loading won items…</div>;
  if (error) return <div style={{ padding: 20, color: 'crimson' }}>{error}</div>;

  return (
    <div style={{ padding: 20 }}>
      <h1>Won Items</h1>
      {won.length === 0 ? (
        <p>No wins yet. Keep bidding!</p>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16 }}>
          {won.map(({ item, highest, finalPaid, finalSessionUrl, paymentUID }) => (
            <div key={item._id} style={{ border: '1px solid #eee', borderRadius: 8, padding: 12 }}>
              <div style={{ display: 'flex', gap: 12 }}>
                {item.image && (
                  <img src={item.image.startsWith('/uploads') ? `${API_BASE}${item.image}` : item.image} alt={item.name} style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 6 }} />
                )}
                <div>
                  <div style={{ fontWeight: 600 }}>{item.name}</div>
                  <div>Winning Bid: ${Number(highest || item.price || 0).toLocaleString()}</div>
                  <div>Ended: {new Date(item.biddingEndTime).toLocaleString()}</div>
                </div>
              </div>
              <div style={{ marginTop: 10 }}>
                {!finalPaid ? (
                  finalSessionUrl ? (
                    <button onClick={() => { window.location.href = finalSessionUrl; }}>Pay Pending Amount</button>
                  ) : (
                    <span style={{ color: '#b36b00' }}>Pending payment link not available</span>
                  )
                ) : (
                  <div style={{ color: 'green' }}>
                    Payment Completed {paymentUID ? (<span>— UID: <code>{paymentUID}</code></span>) : null}
                  </div>
                )}
              </div>
              <div style={{ marginTop: 10 }}>
                <button onClick={() => navigate(`/item/${item._id}`)}>View Details</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default WonItems;