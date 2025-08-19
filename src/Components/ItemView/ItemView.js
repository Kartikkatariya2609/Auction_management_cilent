import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Nav from '../Nav/Nav';
import './ItemView.css';

function ItemView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [mainImage, setMainImage] = useState('');
  const [timeLeft, setTimeLeft] = useState('');

  const API_BASE = process.env.REACT_APP_API_BASE || `http://${window.location.hostname}:5000`;
  const legacyRole = localStorage.getItem('role') || '';
  const userRole = localStorage.getItem('userRole') || '';
  const currentUsername = localStorage.getItem('username') || JSON.parse(localStorage.getItem('user') || '{}')?.username || '';
  const isBidder = (userRole ? userRole === 'bidder' : legacyRole === 'bid');
  const userId = localStorage.getItem('userId');

  // Token payment state
  const [checkingToken, setCheckingToken] = useState(false);
  const [tokenPaid, setTokenPaid] = useState(false);
  const [tokenRemainingMs, setTokenRemainingMs] = useState(0);

  // Seller view of payment status (winner + final payment)
  const [winnerInfo, setWinnerInfo] = useState(null); // { _id, name, email }
  const [finalPaid, setFinalPaid] = useState(false);
  const [finalUID, setFinalUID] = useState('');

  useEffect(() => {
    fetch(`${API_BASE}/items/${id}`)
      .then(res => {
        if (!res.ok) {
          throw new Error('Failed to fetch item');
        }
        return res.json();
      })
      .then(data => {
        setItem(data);
        const mainImagePath = data.image && data.image.startsWith('/uploads') 
          ? `${API_BASE}${data.image}` 
          : `https://via.placeholder.com/400x300?text=${encodeURIComponent(data.name)}`;
        setMainImage(mainImagePath);
        setLoading(false);
      })
      .catch(err => {
        console.error('Error fetching item:', err);
        setError(err.message);
        setLoading(false);
      });
  }, [id, API_BASE]);

  // Fallback: if token payment succeeded on item page, push to bidding page
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('token') === 'success' && id) {
      navigate('/bid-now/' + id, { replace: true });
    }
  }, [id, navigate]);
  
  useEffect(() => {
    let timer;
    if (item && item.biddingEndTime) {
      timer = setInterval(() => {
        const now = new Date();
        const end = new Date(item.biddingEndTime);
        const diff = end - now;
        
        if (diff <= 0) {
          setTimeLeft('Bidding ended');
          clearInterval(timer);
        } else {
          const days = Math.floor(diff / (1000 * 60 * 60 * 24));
          const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
          const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
          const seconds = Math.floor((diff % (1000 * 60)) / 1000);
          
          setTimeLeft(`${days}d ${hours}h ${minutes}m ${seconds}s`);
        }
      }, 1000);
    }
    
    return () => { if (timer) clearInterval(timer); };
  }, [item]);

  // Check token status for bidder
  useEffect(() => {
    const shouldCheck = !!(item && isBidder && userId && currentUsername && item.username && currentUsername !== item.username && Number(item.tokenPrice || 0) > 0);
    if (!shouldCheck) { setTokenPaid(false); return; }
    const run = async () => {
      try {
        setCheckingToken(true);
        const res = await fetch(`${API_BASE}/api/payments/token-status/${id}/${userId}`);
        const json = await res.json();
        setTokenPaid(!!json.paid);
        setTokenRemainingMs(Number(json.remainingMs || 0));
      } catch (e) {
        setTokenPaid(false);
        setTokenRemainingMs(0);
      } finally {
        setCheckingToken(false);
      }
    };
    run();
  }, [API_BASE, id, item, isBidder, userId, currentUsername]);

  // When seller views ended auction, show winner + final payment UID
  useEffect(() => {
    const isOwnerSeller = userRole === 'auctioner' && currentUsername && item && currentUsername === item.username;
    if (!isOwnerSeller) return;
    const isEnded = timeLeft === 'Bidding ended' || (item?.biddingEndTime && new Date(item.biddingEndTime) <= new Date());
    if (!isEnded) return;

    const run = async () => {
      try {
        // Get summary to find winner
        const sRes = await fetch(`${API_BASE}/api/bid-now/summary/${item._id}`);
        const s = await sRes.json();
        const winner = s?.winner || null;
        setWinnerInfo(winner);
        if (winner?._id) {
          // Load payment history to show final payment status + UID
          const hRes = await fetch(`${API_BASE}/api/payments/history/${item._id}?userId=${winner._id}`);
          const hist = await hRes.json();
          const final = Array.isArray(hist?.finals) ? hist.finals.find(f => f.type === 'final') : null;
          if (final && final.status === 'paid') {
            setFinalPaid(true);
            setFinalUID(final.paymentIntentId || final.sessionId || '');
          } else {
            setFinalPaid(false);
            setFinalUID('');
          }
        }
      } catch (e) {
        // ignore UI failure
      }
    };
    run();
  }, [API_BASE, item, userRole, currentUsername, timeLeft]);
  
  const handleThumbnailClick = (imgSrc) => {
    setMainImage(imgSrc);
  };
  
  const handlePlaceBid = () => {
    // If token is required and not paid, block bidding
    if (item && Number(item.tokenPrice || 0) > 0 && !tokenPaid) {
      alert('Please pay the token before placing a bid.');
      return;
    }
    navigate('/bid-now/' + id);
  };

  const handlePayToken = async () => {
    try {
      if (!userId) { alert('Please log in'); return; }
      const res = await fetch(`${API_BASE}/api/payments/token-session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId: id, userId })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Failed to create token session');
      }
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url; // redirect to Stripe
      } else if (data.id) {
        // Fallback if only session id is returned
        window.location.href = `https://checkout.stripe.com/pay/${data.id}`;
      } else {
        alert('Unable to start payment');
      }
    } catch (e) {
      alert(e.message);
    }
  };
  
  if (loading) return <div className="item-view-container"><Nav /><div className="loading">Loading item details...</div></div>;
  if (error) return <div className="item-view-container"><Nav /><div className="error">Error: {error}</div></div>;
  if (!item) return <div className="item-view-container"><Nav /><div className="not-found">Item not found</div></div>;

  const tokenRequired = Number(item.tokenPrice || 0) > 0;

  return (
    <div className="item-view-container">
      <Nav />
      <br/><br/><br/><br/>
      <div className="item-view-content">
        <div className="item-images-section">
          <div className="main-image-container">
            <img src={mainImage} alt={item.name} className="main-image" />
          </div>
          <div className="thumbnails-container">
            <div 
              className={`thumbnail ${mainImage === (item.image.startsWith('/uploads') ? `${API_BASE}${item.image}` : `https://via.placeholder.com/400x300?text=${encodeURIComponent(item.name)}`) ? 'active' : ''}`}
              onClick={() => handleThumbnailClick(item.image.startsWith('/uploads') ? `${API_BASE}${item.image}` : `https://via.placeholder.com/400x300?text=${encodeURIComponent(item.name)}`)}
            >
              <img 
                src={item.image.startsWith('/uploads')
                  ? `${API_BASE}${item.image}`
                  : `https://via.placeholder.com/150?text=${encodeURIComponent(item.name)}`}
                alt={item.name}
                className="item-image"
              />
            </div>
            {item.additionalImages && item.additionalImages.map((img, index) => (
              <div 
                key={index} 
                className={`thumbnail ${mainImage === `${API_BASE}${img}` ? 'active' : ''}`}
                onClick={() => handleThumbnailClick(`${API_BASE}${img}`)}
              >
                <img src={`${API_BASE}${img}`} alt={`${item.name} ${index + 1}`} />
              </div>
            ))}
          </div>
        </div>
        
        <div className="item-details-section">
          <h1 className="item-title">{item.name}</h1>
          
          <div className="item-price-info">
            <div className="price-container">
              <h3>Starting Price</h3>
              <p className="starting-price">${parseFloat(item.startingPrice || item.price).toFixed(2)}</p>
            </div>
            
            <div className="bid-timer-container">
              <h3>{!item.biddingStartTime || new Date(item.biddingStartTime) <= new Date() ? 'Bidding Ends In' : 'Starts On'}</h3>
              <p className="bid-timer">
                {!item.biddingStartTime || new Date(item.biddingStartTime) <= new Date()
                  ? timeLeft
                  : new Date(item.biddingStartTime).toLocaleString()}
              </p>
            </div>
          </div>

          {tokenRequired && (
            <div style={{ marginTop: 8, color: '#555' }}>
              Token required to bid: <b>${Number(item.tokenPrice).toFixed(2)}</b>
              {isBidder && currentUsername !== item.username && (
                <span style={{ marginLeft: 12 }}>
                  Status: {checkingToken ? 'Checking…' : (tokenPaid ? 'Paid' : 'Not paid')}
                  {tokenPaid && tokenRemainingMs > 0 && (
                    <>
                      {' '}| Expires in: {Math.max(0, Math.floor(tokenRemainingMs / 3600000))}h {Math.max(0, Math.floor((tokenRemainingMs % 3600000) / 60000))}m
                    </>
                  )}
                </span>
              )}
            </div>
          )}

          {userRole === 'auctioner' && currentUsername && currentUsername === item.username && timeLeft === 'Bidding ended' && (
            <div style={{ marginTop: 16, padding: 12, border: '1px solid #eee', borderRadius: 8 }}>
              <div style={{ fontWeight: 600, marginBottom: 6 }}>Payment Status (Seller view)</div>
              {winnerInfo ? (
                <div>
                  <div>Winner: {winnerInfo.name || winnerInfo.email || winnerInfo._id}</div>
                  <div>Final Payment: {finalPaid ? 'Paid' : 'Pending'}</div>
                  {finalPaid && finalUID && (
                    <div>UID: <code>{finalUID}</code></div>
                  )}
                </div>
              ) : (
                <div>No winner determined</div>
              )}
            </div>
          )}
          
          {/* Description section */}
          <div className="item-description-section">
            <h2 className="section-title">
              <span className="icon">ⓘ</span> Description
            </h2>
            <div className="item-description">
              {item.description.split('\n').map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>
          </div>
          
          {/* Item Details section */}
          <div className="item-details-container">
            <h2 className="section-title">Item Details</h2>
            
            <div className="details-grid">
              <div className="detail-row">
                <div className="detail-item">
                  <span className="detail-label">Condition</span>
                  <span className="detail-value">{item.condition || 'Not specified'}</span>
                </div>
                {item.provenance && (
                  <div className="detail-item">
                    <span className="detail-label">Provenance</span>
                    <span className="detail-value">{item.provenance}</span>
                  </div>
                )}
              </div>
              
              <div className="detail-row">
                {item.dimensions && (
                  <div className="detail-item">
                    <span className="detail-label">Dimensions</span>
                    <span className="detail-value">{item.dimensions}</span>
                  </div>
                )}
                {item.weight && (
                  <div className="detail-item">
                    <span className="detail-label">Weight</span>
                    <span className="detail-value">{item.weight}</span>
                  </div>
                )}
              </div>
              
              <div className="detail-row">
                {item.material && (
                  <div className="detail-item">
                    <span className="detail-label">Material</span>
                    <span className="detail-value">{item.material}</span>
                  </div>
                )}
                {item.maker && (
                  <div className="detail-item">
                    <span className="detail-label">Maker</span>
                    <span className="detail-value">{item.maker}</span>
                  </div>
                )}
              </div>
              
              <div className="detail-row">
                {item.year && (
                  <div className="detail-item">
                    <span className="detail-label">Year</span>
                    <span className="detail-value">{item.year}</span>
                  </div>
                )}
                {item.authenticity && (
                  <div className="detail-item">
                    <span className="detail-label">Authenticity</span>
                    <span className="detail-value">{item.authenticity}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
          
          <div className="action-buttons">
            {isBidder && currentUsername && item && currentUsername !== item.username && (
              <>
                {tokenRequired && !tokenPaid ? (
                  <button className="bid-button" style={{ background: '#6f42c1' }} onClick={handlePayToken} disabled={checkingToken}>
                    {checkingToken ? 'Checking…' : `Pay Token $${Number(item.tokenPrice).toFixed(2)}`}
                  </button>
                ) : null}
                <button
                  className="bid-button"
                  onClick={handlePlaceBid}
                  disabled={(item.biddingStartTime && new Date(item.biddingStartTime) > new Date()) || (tokenRequired && !tokenPaid)}
                >
                  {item.biddingStartTime && new Date(item.biddingStartTime) > new Date() ? 'Bidding Not Started' : 'Place Bid'}
                </button>
              </>
            )}
            {userRole === 'auctioner' && currentUsername && item && currentUsername === item.username && (
              <button className="bid-button" style={{ background:'#c9302c' }} onClick={async () => {
                const allow = timeLeft === 'Bidding ended' || item.inspectionStatus !== 'Approved';
                if (!allow) { alert('Live auctions cannot be deleted. End or unapprove first.'); return; }
                if (!window.confirm('Permanently delete this auction?')) return;
                try {
                  const API_BASE = process.env.REACT_APP_API_BASE || `http://${window.location.hostname}:5000`;
                  const res = await fetch(`${API_BASE}/items/${item._id}`, { method: 'DELETE' });
                  if (!res.ok) {
                    const err = await res.json().catch(() => ({}));
                    throw new Error(err.message || 'Failed to delete');
                  }
                  alert('Deleted successfully');
                  navigate('/auction-management');
                } catch(e) { alert(e.message); }
              }}>Delete</button>
            )}
            <button className="back-button" onClick={() => navigate('/items-gallery')}>Back to Gallery</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ItemView;
