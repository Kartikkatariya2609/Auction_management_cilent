import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './ChatBot.css';

// Advanced bidder assistant with simple guided flows
// - Live auctions: show currently active auctions
// - Place bid by category: asks category then lists items
// - Upcoming by date: asks for date (today/tomorrow or YYYY-MM-DD) then lists items

const INTENTS = [
  { keys: ['how', 'bid', 'place', 'offer'], answer: 'To place a bid: open the item page, click "Place Bid", enter your amount above the current bid, and confirm.' },
  { keys: ['current bid', 'highest', 'leader'], answer: 'The current bid is the highest valid amount so far. If you are outbid, you will get an alert and can bid again.' },
  { keys: ['end', 'time', 'when', 'close'], answer: 'Each item shows a live countdown. When it hits 0, bidding ends and the highest bidder wins.' },
  { keys: ['payment', 'pay', 'card', 'checkout'], answer: 'After winning, go to Won Items and open the item to proceed to secure checkout.' },
  { keys: ['ship', 'shipping', 'delivery', 'courier'], answer: 'After payment, shipping is arranged by the seller/courier. Track it in Shipping -> Track.' },
  { keys: ['won', 'winner', 'my wins'], answer: 'See your wins under "Won Items". From there you can pay and track shipment.' },
  { keys: ['contact', 'support', 'help'], answer: 'For more help, use Contact Us or ask me here.' },
];

function basicMatch(text) {
  const t = text.toLowerCase();
  for (const intent of INTENTS) {
    if (intent.keys.some(k => t.includes(k))) return intent.answer;
  }
  return null;
}

function parseDateInput(s) {
  const t = s.trim().toLowerCase();
  const now = new Date();
  if (t === 'today') {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return d;
  }
  if (t === 'tomorrow') {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return d;
  }
  // YYYY-MM-DD
  const m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) {
    const d = new Date(parseInt(m[1]), parseInt(m[2]) - 1, parseInt(m[3]));
    if (!isNaN(d.getTime())) return d;
  }
  return null;
}

export default function ChatBot() {
  const navigate = useNavigate();
  const API_BASE = process.env.REACT_APP_API_BASE || `http://${window.location.hostname}:5000`;

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([
    { role: 'bot', text: 'Hi! I can show live auctions, upcoming auctions by date, or items by category to help you place a bid.' }
  ]);
  const [itemsCache, setItemsCache] = useState([]);
  const [botState, setBotState] = useState({ awaiting: null }); // 'category_for_bid' | 'date_for_upcoming'
  const listRef = useRef(null);

  useEffect(() => {
    if (open && itemsCache.length === 0) {
      fetchItemsOnce();
    }
  }, [open]);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages, open]);

  const fetchItemsOnce = async () => {
    try {
      const res = await fetch(`${API_BASE}/items`);
      const data = await res.json();
      const list = Array.isArray(data?.item) ? data.item : Array.isArray(data) ? data : [];
      setItemsCache(list);
    } catch (e) {
      // Silent; will degrade gracefully
    }
  };

  const now = new Date();
  const isApproved = (it) => it.inspectionStatus === 'Approved' || it.status === 'Approved';
  const notEnded = (it) => !it.biddingEndTime || new Date(it.biddingEndTime) > now;
  const hasStarted = (it) => !it.biddingStartTime || new Date(it.biddingStartTime) <= now;

  const liveItems = () => itemsCache.filter(it => isApproved(it) && notEnded(it) && hasStarted(it));
  const categories = () => Array.from(new Set(itemsCache.filter(it => isApproved(it)).map(i => i.category).filter(Boolean))).sort();

  const upcomingOnDate = (date) => {
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const end = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
    return itemsCache.filter(it => isApproved(it) && notEnded(it) && it.biddingStartTime)
      .filter(it => {
        const st = new Date(it.biddingStartTime);
        return st >= start && st < end;
      });
  };

  const fmtMoney = (n) => `$${parseFloat(n).toLocaleString()}`;
  const timeLeft = (end) => {
    if (!end) return '—';
    const diff = new Date(end) - new Date();
    if (diff <= 0) return 'Ended';
    const d = Math.floor(diff / (1000*60*60*24));
    const h = Math.floor((diff % (1000*60*60*24)) / (1000*60*60));
    const m = Math.floor((diff % (1000*60*60)) / (1000*60));
    return `${d}d ${h}h ${m}m`;
  };

  const pushBotText = (text) => setMessages(prev => [...prev, { role: 'bot', text }]);
  const pushBotChips = (text, chips) => setMessages(prev => [...prev, { role: 'bot', text, chips }]);
  const pushBotList = (text, items) => setMessages(prev => [...prev, { role: 'bot', text, list: items }]);

  const handleSend = async () => {
    const text = input.trim();
    if (!text) return;
    setMessages(prev => [...prev, { role: 'user', text }]);
    setInput('');

    if (itemsCache.length === 0) await fetchItemsOnce();

    // Awaiting flows first
    if (botState.awaiting === 'category_for_bid') {
      const cat = text;
      const items = liveItems().filter(i => (i.category || '').toLowerCase() === cat.toLowerCase()).slice(0, 5);
      if (items.length === 0) {
        pushBotText(`No live items found in ${cat}. Try another category or ask for upcoming auctions by date.`);
      } else {
        pushBotList(`Top live items in ${cat}:`, items.map(i => ({
          id: i._id,
          name: i.name,
          price: fmtMoney(i.currentBid || i.startingPrice || i.price),
          ends: timeLeft(i.biddingEndTime),
          image: i.image,
        })));
      }
      setBotState({ awaiting: null });
      return;
    }

    if (botState.awaiting === 'date_for_upcoming') {
      const d = parseDateInput(text);
      if (!d) {
        pushBotText('Please enter a valid date: YYYY-MM-DD, or say Today/Tomorrow.');
        return;
      }
      const items = upcomingOnDate(d).slice(0, 6);
      if (items.length === 0) {
        pushBotText(`No upcoming auctions on ${d.toDateString()}. Try another date.`);
      } else {
        pushBotList(`Upcoming auctions on ${d.toDateString()}:`, items.map(i => ({
          id: i._id,
          name: i.name,
          price: fmtMoney(i.startingPrice || i.price),
          starts: new Date(i.biddingStartTime).toLocaleString(),
          image: i.image,
        })));
      }
      setBotState({ awaiting: null });
      return;
    }

    const lower = text.toLowerCase();

    // Live auctions intent
    if (/(live\s+auctions?|show\s+live|what\s+is\s+live)/.test(lower)) {
      const items = liveItems().slice(0, 6);
      if (items.length === 0) pushBotText('No live auctions right now. Ask me about upcoming auctions by date.');
      else pushBotList('Live auctions:', items.map(i => ({ id: i._id, name: i.name, price: fmtMoney(i.currentBid || i.startingPrice || i.price), ends: timeLeft(i.biddingEndTime), image: i.image })));
      return;
    }

    // Place bid amount by category
    if (/(place|make).*(bid)|bid.*(amount|now)|categories?\b/.test(lower)) {
      const cats = categories();
      if (cats.length === 0) {
        pushBotText('No categories available yet. Try again later.');
        return;
      }
      pushBotChips('Choose a category to see live items:', cats.slice(0, 10).map(c => ({ label: c, value: c, action: 'choose_category' })));
      setBotState({ awaiting: 'category_for_bid' });
      return;
    }

    // Upcoming by date
    if (/(upcoming|start).*(date|when)|show.*upcoming/.test(lower)) {
      pushBotChips('Pick a date (or type it as YYYY-MM-DD):', [
        { label: 'Today', value: 'today', action: 'choose_date' },
        { label: 'Tomorrow', value: 'tomorrow', action: 'choose_date' },
      ]);
      setBotState({ awaiting: 'date_for_upcoming' });
      return;
    }

    // Fallback basic intents
    const found = basicMatch(text);
    pushBotText(found || 'I can show live auctions, upcoming auctions by date, or items by category to help you place a bid.');
  };

  const handleKey = (e) => { if (e.key === 'Enter') handleSend(); };

  const onChipClick = async (chip) => {
    if (chip.action === 'choose_category') {
      // Simulate the same as typing the category
      setMessages(prev => [...prev, { role: 'user', text: chip.value }]);
      setInput('');
      setBotState({ awaiting: 'category_for_bid' });
      // Immediately resolve with category flow
      const items = liveItems().filter(i => (i.category || '').toLowerCase() === chip.value.toLowerCase()).slice(0, 5);
      if (items.length === 0) pushBotText(`No live items found in ${chip.value}.`);
      else pushBotList(`Top live items in ${chip.value}:`, items.map(i => ({ id: i._id, name: i.name, price: fmtMoney(i.currentBid || i.startingPrice || i.price), ends: timeLeft(i.biddingEndTime), image: i.image })));
      setBotState({ awaiting: null });
      return;
    }
    if (chip.action === 'choose_date') {
      setMessages(prev => [...prev, { role: 'user', text: chip.value }]);
      const d = parseDateInput(chip.value);
      if (!d) { pushBotText('Invalid date. Try Today/Tomorrow or YYYY-MM-DD.'); return; }
      const items = upcomingOnDate(d).slice(0, 6);
      if (items.length === 0) pushBotText(`No upcoming auctions on ${d.toDateString()}.`);
      else pushBotList(`Upcoming auctions on ${d.toDateString()}:`, items.map(i => ({ id: i._id, name: i.name, price: fmtMoney(i.startingPrice || i.price), starts: new Date(i.biddingStartTime).toLocaleString(), image: i.image })));
      setBotState({ awaiting: null });
      return;
    }
  };

  const gotoItem = (id) => navigate(`/item/${id}`);

  return (
    <>
      <button className="cb-fab" aria-label="Open chat" onClick={() => setOpen(v => !v)}>
        {open ? '✖' : '💬'}
      </button>

      {open && (
        <div className="cb-panel">
          <div className="cb-header">
            <div className="cb-title">Bidder Assistant</div>
            <div className="cb-sub">Online</div>
          </div>

          <div className="cb-messages" ref={listRef}>
            {messages.map((m, i) => (
              <div key={i} className={`cb-msg ${m.role === 'bot' ? 'bot' : 'user'}`}>
                <div className="cb-bubble">
                  {m.text}
                  {m.chips && (
                    <div className="cb-chips">
                      {m.chips.map((chip, idx) => (
                        <button key={idx} className="cb-chip" onClick={() => onChipClick(chip)}>{chip.label}</button>
                      ))}
                    </div>
                  )}
                  {m.list && (
                    <div className="cb-list">
                      {m.list.map((it, idx) => (
                        <div key={idx} className="cb-list-item">
                          <div className="cb-list-info">
                            <div className="cb-list-title">{it.name}</div>
                            <div className="cb-list-sub">{it.starts ? `Starts: ${it.starts}` : `Price: ${it.price} · Ends in: ${it.ends || '—'}`}</div>
                          </div>
                          <button className="cb-list-btn" onClick={() => gotoItem(it.id)}>View</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="cb-input">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKey}
              placeholder="Ask: live auctions, place bid by category, or upcoming by date…"
            />
            <button onClick={handleSend}>Send</button>
          </div>
        </div>
      )}
    </>
  );
}