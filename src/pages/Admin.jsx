import { useState, useEffect, useRef, useCallback } from 'react';
import { Shield, User, Search, AlertCircle } from 'lucide-react';
import { toast } from 'react-hot-toast';
import './Admin.css';

const Admin = () => {
  const [isAdminLogged, setIsAdminLogged] = useState(sessionStorage.getItem('ielts_admin_logged') === 'true');
  const [adminUser, setAdminUser] = useState('');
  const [adminPass, setAdminPass] = useState('');
  const [users, setUsers] = useState([]);
  
  // Search states
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatches, setSearchMatches] = useState([]);
  const [searchedUser, setSearchedUser] = useState(null);
  const [selectedPlan, setSelectedPlan] = useState('free');
  const [searchError, setSearchError] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [isUpdatingPlan, setIsUpdatingPlan] = useState(false);

  const tableRef = useRef(null);

  const API_BASE = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:5001'
    : '';

  useEffect(() => {
    const el = tableRef.current;
    if (!el) return;
    const handleWheel = (e) => {
      if (e.deltaY !== 0) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [isAdminLogged, users]);

  const loadUsers = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}/api/admin/users`, {
        headers: { Authorization: `Bearer ${sessionStorage.getItem('ielts_admin_token')}` }
      });
      if (response.status === 401) {
        sessionStorage.removeItem('ielts_admin_logged');
        sessionStorage.removeItem('ielts_admin_token');
        setIsAdminLogged(false);
        toast.error("Admin seansingiz tugagan. Qaytadan kiring.");
        return;
      }
      if (!response.ok) throw new Error(`Failed to load users (${response.status})`);
      setUsers(await response.json());
    } catch (err) {
      console.error("Failed to fetch admin users:", err);
      toast.error("Foydalanuvchilarni yuklashda xatolik yuz berdi.");
    }
  }, [API_BASE]);

  useEffect(() => {
    if (!isAdminLogged) return;
    const timerId = window.setTimeout(loadUsers, 0);
    return () => window.clearTimeout(timerId);
  }, [isAdminLogged, loadUsers]);

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    try {
      const response = await fetch(`${API_BASE}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: adminUser, password: adminPass })
      });
      if (!response.ok) {
        toast.error(response.status === 503
          ? "Admin login sozlanmagan. Vercel Environment Variables'ni tekshiring."
          : "Xatolik: Login yoki parol noto'g'ri!");
        return;
      }
      const { token } = await response.json();
      sessionStorage.setItem('ielts_admin_token', token);
      sessionStorage.setItem('ielts_admin_logged', 'true');
      setIsAdminLogged(true);
      toast.success("Admin sifatida muvaffaqiyatli kirdingiz! 🛡️");
    } catch (error) {
      console.error("Admin login error:", error);
      toast.error("Serverga ulanishda xatolik yuz berdi.");
    }
  };

  const handleUpdatePlan = async () => {
    if (!searchedUser || isUpdatingPlan) return;
    setIsUpdatingPlan(true);
    try {
      const response = await fetch(`${API_BASE}/api/admin/update-plan`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionStorage.getItem('ielts_admin_token')}`
        },
        body: JSON.stringify({ email: searchedUser.email, plan: selectedPlan })
      });
      if (response.status === 401) {
        sessionStorage.removeItem('ielts_admin_logged');
        sessionStorage.removeItem('ielts_admin_token');
        setIsAdminLogged(false);
        toast.error("Admin seansingiz tugagan. Qaytadan kiring.");
        return;
      }
      if (!response.ok) throw new Error(`Plan update failed (${response.status})`);

      const updatedUser = { ...searchedUser, plan: selectedPlan };
      setSearchedUser(updatedUser);
      setUsers(currentUsers => currentUsers.map(user =>
        user.email === updatedUser.email ? updatedUser : user
      ));
      toast.success(`${updatedUser.name} uchun tarif ${selectedPlan.toUpperCase()} qilib saqlandi.`);
    } catch (err) {
      console.error("Error updating plan:", err);
      toast.error("Tarifni saqlashda xatolik yuz berdi. Qaytadan urinib ko'ring.");
    } finally {
      setIsUpdatingPlan(false);
    }
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    setSearchError('');
    setSearchedUser(null);
    setSearchMatches([]);
    const query = searchQuery.trim();
    if (!query) return;

    setIsSearching(true);
    try {
      const response = await fetch(`${API_BASE}/api/admin/users?search=${encodeURIComponent(query)}`, {
        headers: { Authorization: `Bearer ${sessionStorage.getItem('ielts_admin_token')}` }
      });
      if (response.status === 401) {
        sessionStorage.removeItem('ielts_admin_logged');
        sessionStorage.removeItem('ielts_admin_token');
        setIsAdminLogged(false);
        toast.error("Admin seansingiz tugagan. Qaytadan kiring.");
        return;
      }
      if (!response.ok) throw new Error(`User search failed (${response.status})`);
      const matches = await response.json();
      if (matches.length === 0) {
        setSearchError("Bu ism yoki emailga mos foydalanuvchi topilmadi.");
      } else if (matches.length === 1) {
        setSearchedUser(matches[0]);
        setSelectedPlan(matches[0].plan || 'free');
      } else {
        setSearchMatches(matches);
      }
    } catch (err) {
      console.error("User search failed:", err);
      setSearchError("Qidiruvda xatolik yuz berdi. Qaytadan urinib ko'ring.");
    } finally {
      setIsSearching(false);
    }
  };

  const selectUser = (user) => {
    setSearchedUser(user);
    setSelectedPlan(user.plan || 'free');
    setSearchMatches([]);
  };

  if (!isAdminLogged) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%', minHeight: '80vh', background: '#f8fafc', borderRadius: '1rem' }}>
        <form onSubmit={handleAdminLogin} style={{ background: 'white', padding: '3.5rem', borderRadius: '1.5rem', width: '420px', display: 'flex', flexDirection: 'column', gap: '1.5rem', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.1)' }}>
          <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
            <div style={{ width: '80px', height: '80px', background: '#f3e8ff', borderRadius: '50%', display: 'flex', justifyContent: 'center', alignItems: 'center', margin: '0 auto 1.5rem auto' }}>
              <Shield size={40} color="#8b5cf6" />
            </div>
            <h2 style={{ color: '#0f172a', margin: 0, fontFamily: 'Outfit', fontSize: '1.8rem', fontWeight: 800 }}>Admin Login</h2>
            <p style={{ color: '#64748b', fontSize: '0.9rem', marginTop: '0.5rem' }}>Tizimga kirish uchun maxfiy kalitlarni kiriting</p>
          </div>
          <input 
            type="text" 
            placeholder="Admin login"
            value={adminUser} 
            onChange={e => setAdminUser(e.target.value)} 
            style={{ padding: '1rem', borderRadius: '0.75rem', border: '1px solid #cbd5e1', fontSize: '0.95rem', outline: 'none' }} 
            required 
          />
          <input 
            type="password" 
            placeholder="Parol"
            value={adminPass} 
            onChange={e => setAdminPass(e.target.value)} 
            style={{ padding: '1rem', borderRadius: '0.75rem', border: '1px solid #cbd5e1', fontSize: '0.95rem', outline: 'none' }} 
            required 
          />
          <button type="submit" style={{ background: '#8b5cf6', color: 'white', padding: '1rem', borderRadius: '0.75rem', fontSize: '1rem', fontWeight: 700, border: 'none', cursor: 'pointer', marginTop: '0.5rem' }}>
            Kirish
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="admin-container">
      <div className="admin-header-card">
        <div className="shield-icon-wrapper">
          <Shield size={36} color="#8b5cf6" />
        </div>
        <div className="header-text-block">
          <h2 className="admin-title">Ahror's Admin CRM</h2>
          <p className="admin-subtitle">Foydalanuvchini toping, tarifini tanlang va o‘zgarishni saqlang.</p>
        </div>
      </div>

      <div className="admin-grid">
        {/* Left Side: Search & Verify Tool */}
        <div className="admin-card">
          <div className="card-header" style={{ marginBottom: '1.5rem' }}>
            <h3>Foydalanuvchini Qidirish va Tasdiqlash</h3>
          </div>
          <form onSubmit={handleSearch} style={{ display: 'flex', gap: '1rem', marginBottom: '2rem' }}>
            <input 
              type="text"
              placeholder="Ism, username yoki email kiriting..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              style={{ flex: 1, padding: '0.85rem', borderRadius: '0.5rem', border: '1px solid #cbd5e1', outline: 'none' }}
              required
            />
            <button type="submit" disabled={isSearching} style={{ background: '#8b5cf6', color: 'white', padding: '0 1.5rem', borderRadius: '0.5rem', fontWeight: 600, border: 'none', cursor: isSearching ? 'wait' : 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Search size={18} /> {isSearching ? 'Qidirilmoqda...' : 'Izlash'}
            </button>
          </form>

          {searchMatches.length > 0 && (
            <div style={{ display: 'grid', gap: '0.5rem', marginBottom: '1rem' }}>
              {searchMatches.map(user => (
                <button
                  type="button"
                  key={user.email}
                  onClick={() => selectUser(user)}
                  style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', padding: '0.85rem 1rem', border: '1px solid #cbd5e1', borderRadius: '0.5rem', background: 'transparent', textAlign: 'left', cursor: 'pointer' }}
                >
                  <span><strong>{user.name || 'Ismsiz foydalanuvchi'}</strong><br /><span style={{ color: '#64748b' }}>{user.email}</span></span>
                  <span className={`plan-pill plan-${user.plan || 'free'}`}>
                    {(user.plan || 'free') === 'pro_plus' ? '👑 Pro+' : (user.plan || 'free') === 'pro' ? '🚀 Pro' : '🎁 Free'}
                  </span>
                </button>
              ))}
            </div>
          )}

          {searchError && (
            <div style={{ padding: '1rem', background: '#fee2e2', color: '#ef4444', borderRadius: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
              <AlertCircle size={18} /> {searchError}
            </div>
          )}

          {searchedUser && (
            <div className="searched-user-box">
              <h4 style={{ margin: '0 0 1rem 0' }}>Topilgan Foydalanuvchi:</h4>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                  <strong>{searchedUser.name}</strong> <br/>
                  <span style={{ color: '#64748b', fontSize: '0.9rem' }}>{searchedUser.email}</span>
                </div>
                <div>
                  <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#64748b', marginRight: '0.5rem' }}>Joriy Tarif:</span>
                  <span className={`plan-pill plan-${searchedUser.plan}`}>
                    {searchedUser.plan === 'free' && '🎁 Free'}
                    {searchedUser.plan === 'pro' && '🚀 Pro'}
                    {searchedUser.plan === 'pro_plus' && '👑 Pro+'}
                  </span>
                </div>
              </div>
              <div style={{ marginTop: '1.5rem', display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                <label htmlFor="plan-select" style={{ fontWeight: 600 }}>Yangi tarif:</label>
                <select
                  id="plan-select"
                  value={selectedPlan}
                  onChange={event => setSelectedPlan(event.target.value)}
                  style={{ padding: '0.7rem 1rem', borderRadius: '0.5rem', border: '1px solid #cbd5e1' }}
                >
                  <option value="free">🎁 Free — 0 so‘m</option>
                  <option value="pro">🚀 Pro — 15 000 so‘m/oy</option>
                  <option value="pro_plus">👑 Pro+ — 45 000 so‘m/oy</option>
                </select>
                <button
                  className="act-btn act-pro"
                  onClick={handleUpdatePlan}
                  disabled={isUpdatingPlan || selectedPlan === (searchedUser.plan || 'free')}
                  style={{ opacity: isUpdatingPlan || selectedPlan === (searchedUser.plan || 'free') ? 0.6 : 1 }}
                >
                  {isUpdatingPlan ? 'Saqlanmoqda...' : 'Tarifni saqlash'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Side: Users CRM Table List */}
        <div className="admin-card users-crm-card">
          <div className="card-header">
            <h3>Barcha A'zolar Bazasi</h3>
            <span className="user-count-badge">{users.length} ta a'zo</span>
          </div>

          <div className="users-table-wrapper" ref={tableRef}>
            <table className="users-table">
              <thead>
                <tr>
                  <th>Foydalanuvchi</th>
                  <th>Email / Login</th>
                  <th>Joriy Tarif</th>
                </tr>
              </thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.email}>
                    <td className="user-info-td">
                      <div className="user-avatar-small">
                        <User size={16} />
                      </div>
                      <div>
                        <strong>{u.name}</strong>
                      </div>
                    </td>
                    <td><span className="tg-username" style={{ color: '#64748b' }}>{u.email}</span></td>
                    <td>
                      <span className={`plan-pill plan-${u.plan}`}>
                        {u.plan === 'free' && '🎁 Free'}
                        {u.plan === 'pro' && '🚀 Pro'}
                        {u.plan === 'pro_plus' && '👑 Pro+'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Admin;
