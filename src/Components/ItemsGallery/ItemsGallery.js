import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './ItemsGallery.css';
import Nav from '../Nav/Nav';

function ItemsGallery() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('');
  const navigate = useNavigate();

  const userRole = localStorage.getItem('userRole') || '';
  const username = localStorage.getItem('username') || '';

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        // Always load marketplace items
        const res = await fetch('http://localhost:5000/items');
        const data = await res.json();
        const list = Array.isArray(data?.item) ? data.item : Array.isArray(data) ? data : [];
        setItems(list);
        setLoading(false);
      } catch (err) {
        console.error('Error fetching items:', err);
        setError('Failed to fetch items');
        setLoading(false);
      }
    };
    load();
  }, []);

  const handleViewDetails = (item) => {
    navigate(`/item/${item._id}`);
  };

  const now = new Date();
  const isEnded = (it) => it.biddingEndTime && new Date(it.biddingEndTime) <= now;
  const hasStarted = (it) => !it.biddingStartTime || new Date(it.biddingStartTime) <= now;

  // Show only approved & not-ended
  const visibleItems = items.filter(item => {
    const approved = item.inspectionStatus === 'Approved' || item.status === 'Approved';
    const notEnded = !item.biddingEndTime || new Date(item.biddingEndTime) > now;
    return approved && notEnded;
  });

  const filteredItems = visibleItems.filter(item => {
    const matchesSearch = item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.category || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = !selectedCategory || (item.category === selectedCategory);
    return matchesSearch && matchesCategory;
  });

  const handleSuggestionClick = (item) => {
    setSearchTerm('');
    setShowSuggestions(false);
    navigate(`/item/${item._id}`);
  };

  const timeLeftText = (end) => {
    if (!end) return '—';
    const diff = new Date(end) - new Date();
    if (diff <= 0) return 'Bidding ended';
    const d = Math.floor(diff / (1000*60*60*24));
    const h = Math.floor((diff % (1000*60*60*24)) / (1000*60*60));
    const m = Math.floor((diff % (1000*60*60)) / (1000*60));
    return `${d}d ${h}h ${m}m`;
  };

  const handleReauction = async (item) => {
    const newEnd = prompt('Enter new bidding end time (YYYY-MM-DDTHH:mm):');
    if (!newEnd) return;
    const dt = new Date(newEnd);
    if (Number.isNaN(dt.getTime()) || dt <= new Date()) {
      alert('Please enter a valid future datetime');
      return;
    }
    try {
      const res = await fetch(`http://localhost:5000/items/relist/${item._id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ biddingEndTime: dt.toISOString() })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Failed to re-auction item');
      }
      alert('Item relisted successfully');
      // refresh list
      const refreshed = await fetch(userRole === 'auctioner' && username ? `http://localhost:5000/items/seller/${encodeURIComponent(username)}` : 'http://localhost:5000/items');
      const data = await refreshed.json();
      const list = Array.isArray(data?.item) ? data.item : Array.isArray(data) ? data : [];
      setItems(list);
    } catch (e) {
      alert(e.message);
    }
  };

  if (loading) return (
    <div className="gallery-container">
      <Nav />
      <div className="loading">Loading items...</div>
    </div>
  );

  if (error) return (
    <div className="gallery-container">
      <Nav />
      <div className="error">Error: {error}</div>
    </div>
  );

  return (
    <div className="gallery-container">
      <Nav />
      <br /><br /><br /><br />
      <div className="gallery-hero">
        <h1 className="gallery-heading">ACTIVE AUCTIONS</h1>
        <p className="gallery-sub">Explore live and upcoming listings</p>
        <div className="gallery-meta">{filteredItems.length} items</div>
      </div>
     
      <div style={{ display: 'flex', gap: '10px', marginBottom: '15px', alignItems: 'center', position: 'relative' }}>
        <input
          type="text"
          name="gallerySearch"
          placeholder="Search auctions..."
          value={searchTerm}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          onChange={(e) => { const v = e.target.value; setSearchTerm(v); setShowSuggestions(!!v.trim()); }}
          onFocus={() => { if (searchTerm.trim()) setShowSuggestions(true); }}
          style={{ flex: '1', padding: '10px', border: '1px solid #ddd', borderRadius: '6px' }}
        />
        {showSuggestions && (
          <div style={{ position: 'absolute', top: '40px', left: 0, right: 0, background: '#fff', border: '1px solid #eee', borderRadius: '6px', zIndex: 2, maxHeight: '220px', overflowY: 'auto' }}>
            <div style={{ padding: '8px 10px', borderBottom: '1px solid #f5f5f5', color: '#666', fontSize: '12px' }}>Categories</div>
            {Array.from(new Set(visibleItems.map(i => i.category).filter(Boolean)))
              .filter(cat => !searchTerm || cat.toLowerCase().includes(searchTerm.toLowerCase()))
              .map((cat) => (
                <div key={cat}
                  onClick={() => { setSelectedCategory(cat); setSearchTerm(cat); setShowSuggestions(false); }}
                  style={{ padding: '10px', cursor: 'pointer' }}
                >{cat}</div>
              ))}
            <div style={{ padding: '8px 10px', borderBottom: '1px solid #f5f5f5', color: '#666', fontSize: '12px' }}>Auctions</div>
            {visibleItems
              .filter(i => i.name.toLowerCase().includes(searchTerm.toLowerCase()))
              .slice(0, 8)
              .map((i) => (
                <div key={i._id}
                  onClick={() => { setShowSuggestions(false); navigate(`/item/${i._id}`); }}
                  style={{ padding: '10px', cursor: 'pointer', display: 'flex', gap: '10px', alignItems: 'center' }}
                >
                  <img alt={i.name} src={i.image?.startsWith('/uploads') ? `http://localhost:5000${i.image}` : `https://via.placeholder.com/40?text=${encodeURIComponent(i.name)}`} style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 4 }} />
                  <div>
                    <div style={{ fontWeight: 600 }}>{i.name}</div>
                    <div style={{ fontSize: 12, color: '#666' }}>{i.category || 'Uncategorized'}</div>
                  </div>
                </div>
              ))}
          </div>
        )}
        <div className="gallery-filters">
          <div className={`chip ${selectedCategory === '' ? 'active' : ''}`} onClick={() => setSelectedCategory('')}>All Categories</div>
          {Array.from(new Set(visibleItems.map(i => i.category).filter(Boolean))).map(cat => (
            <div key={cat} className={`chip ${selectedCategory === cat ? 'active' : ''}`} onClick={() => setSelectedCategory(cat)}>{cat}</div>
          ))}
        </div>
      </div>

      <div className="gallery-grid">
        {filteredItems.length === 0 ? (
          <p>No items available in the gallery.</p>
        ) : (
          filteredItems.map(item => (
            <div key={item._id} className="gallery-item" onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
              e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
            }}>
              {parseFloat(item.price) < 30 && <span className="sale-badge">SALE</span>}
              <img
                src={item.image?.startsWith('/uploads')
                  ? `http://localhost:5000${item.image}`
                  : `https://via.placeholder.com/600x400?text=${encodeURIComponent(item.name)}`}
                alt={item.name}
                className="item-image"
              />
              <h3 className="item-name">{item.name}</h3>
              <div className="item-price">Starting Price<br/><strong>${parseFloat(item.startingPrice || item.price).toFixed(2)}</strong></div>
              <div className="bidding-info">
                {hasStarted(item) ? (
                  <>Bidding Ends In<br/><strong>{timeLeftText(item.biddingEndTime)}</strong></>
                ) : (
                  <>Starts On<br/><strong>{new Date(item.biddingStartTime).toLocaleString()}</strong></>
                )}
              </div>
              <p className="item-description">{(item.description || '').substring(0, 110)}...</p>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  className="add-to-cart-btn"
                  onClick={() => handleViewDetails(item)}
                >
                  {hasStarted(item) ? 'View Details' : 'Preview'}
                </button>
                {userRole === 'auctioner' && username && item.username === username && isEnded(item) && (
                  <button className="add-to-cart-btn" style={{ background: '#0a7' }} onClick={() => handleReauction(item)}>
                    Re-auction
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default ItemsGallery;
