import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

function TrackUserBids() {
  const navigate = useNavigate();
  const API_BASE = process.env.REACT_APP_API_BASE || `http://${window.location.hostname}:5000`;
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const now = useMemo(() => new Date(), []);

  useEffect(() => {
    const username = localStorage.getItem('username');
    if (!username) {
      navigate('/login');
      return;
    }

    async function load() {
      try {
        setLoading(true);
        // 1) Load seller items
        const itemsRes = await fetch(`${API_BASE}/items/seller/${username}`);
        const itemsJson = await itemsRes.json();
        const sellerItems = itemsJson.item || [];

        // 2) For each item, load summary and bidders
        const enriched = await Promise.all(
          sellerItems.map(async (it) => {
            try {
              const [summaryRes, bidsRes] = await Promise.all([
                fetch(`${API_BASE}/api/bid-now/summary/${it._id}`),
                fetch(`${API_BASE}/api/bid-now/item/${it._id}`)
              ]);
              const summary = await summaryRes.json();
              const bids = await bidsRes.json();

              // Unique active bidders
              const uniqueIds = Array.from(new Set((Array.isArray(bids) ? bids : []).map(b => String(b.userId))));

              // Fetch up to 5 usernames for display
              const previewIds = uniqueIds.slice(0, 5);
              const users = await Promise.all(
                previewIds.map(async (uid) => {
                  try {
                    const ures = await fetch(`${API_BASE}/users/${uid}`);
                    const ujson = await ures.json();
                    // backend returns { user: {...} } in some routes; normalize
                    const u = ujson.user || ujson || {};
                    return u.username || u.name || u.email || uid;
                  } catch {
                    return uid;
                  }
                })
              );

              const endsAt = it.biddingEndTime ? new Date(it.biddingEndTime) : null;
              const isActive = endsAt ? endsAt > now && it.inspectionStatus === 'Approved' : false;

              return {
                _id: it._id,
                name: it.name,
                image: it.image,
                endsAt,
                isActive,
                highestBid: summary?.highestBid ?? null,
                totalBids: summary?.totalBids ?? (Array.isArray(bids) ? bids.length : 0),
                uniqueBidders: uniqueIds.length,
                bidderNamesPreview: users,
                bidderNamesMore: Math.max(0, uniqueIds.length - users.length)
              };
            } catch {
              return {
                _id: it._id,
                name: it.name,
                image: it.image,
                endsAt: it.biddingEndTime ? new Date(it.biddingEndTime) : null,
                isActive: false,
                highestBid: null,
                totalBids: 0,
                uniqueBidders: 0,
                bidderNamesPreview: [],
                bidderNamesMore: 0
              };
            }
          })
        );

        setItems(enriched);
        setLoading(false);
      } catch (e) {
        setError('Failed to load bids');
        setLoading(false);
      }
    }

    load();
  }, [API_BASE, navigate, now]);

  if (loading) {
    return <div style={{ padding: 20 }}>Loading active bidders…</div>;
  }

  if (error) {
    return <div style={{ padding: 20, color: 'crimson' }}>{error}</div>;
  }

  const activeItems = items.filter(i => i.isActive);

  return (
    <div style={{ padding: 20 }}>
      <h1>Live Bidding Activity</h1>
      <p>See who is actively bidding on your live auctions.</p>

      {activeItems.length === 0 ? (
        <div>No active auctions right now.</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16 }}>
          {activeItems.map((it) => (
            <div key={it._id} style={{ border: '1px solid #e5e5e5', borderRadius: 8, padding: 16 }}>
              <div style={{ display: 'flex', gap: 12 }}>
                {it.image ? (
                  <img src={it.image.startsWith('/uploads') ? `${API_BASE}${it.image}` : it.image} alt={it.name} style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 6 }} />
                ) : null}
                <div>
                  <h3 style={{ margin: '0 0 6px 0' }}>{it.name}</h3>
                  <div style={{ fontSize: 14, color: '#555' }}>
                    Ends: {it.endsAt ? it.endsAt.toLocaleString() : '—'}
                  </div>
                  <div style={{ marginTop: 6, fontSize: 14 }}>
                    Highest Bid: {it.highestBid != null ? `$${Number(it.highestBid).toLocaleString()}` : '—'}
                  </div>
                </div>
              </div>

              <div style={{ marginTop: 12 }}>
                <strong>{it.uniqueBidders}</strong> unique bidder{it.uniqueBidders === 1 ? '' : 's'} · {it.totalBids} total bid{it.totalBids === 1 ? '' : 's'}
              </div>

              <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {it.bidderNamesPreview.map((name, idx) => (
                  <span key={idx} style={{ background: '#f3f4f6', padding: '4px 8px', borderRadius: 999, fontSize: 12 }}>{name}</span>
                ))}
                {it.bidderNamesMore > 0 && (
                  <span style={{ background: '#e5e7eb', padding: '4px 8px', borderRadius: 999, fontSize: 12 }}>+{it.bidderNamesMore} more</span>
                )}
              </div>

              <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
                <button onClick={() => navigate(`/item/${it._id}`)}>View Item</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default TrackUserBids;


