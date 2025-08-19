import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

const MyBids = () => {
  const navigate = useNavigate();
  const API_BASE = process.env.REACT_APP_API_BASE || `http://${window.location.hostname}:5000`;
  const [bids, setBids] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const userId = localStorage.getItem('userId');
    if (!userId) { navigate('/login'); return; }
    const load = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/bid-now/user/${userId}`);
        const data = await res.json();
        setBids(Array.isArray(data) ? data : []);
      } catch (e) {
        setError('Failed to load your bids');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [API_BASE, navigate]);

  if (loading) return <div style={{ padding: 20 }}>Loading your bids…</div>;
  if (error) return <div style={{ padding: 20, color: 'crimson' }}>{error}</div>;

  return (
    <div style={{ padding: 20 }}>
      <h1>My Bids</h1>
      {bids.length === 0 ? (
        <p>You haven't placed any bids yet.</p>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16 }}>
          {bids.map(b => (
            <div key={b._id} style={{ border: '1px solid #eee', borderRadius: 8, padding: 12 }}>
              <div style={{ fontWeight: 600 }}>Bid: ${Number(b.bidAmount).toLocaleString()}</div>
              <div>Placed: {new Date(b.bidTimestamp || b.createdAt).toLocaleString()}</div>
              <button style={{ marginTop: 8 }} onClick={() => navigate(`/item/${b.itemId}`)}>View Auction</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default MyBids;