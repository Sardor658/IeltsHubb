import { useEffect, useState } from 'react';

const API_BASE = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://localhost:5001'
  : '';

export const useCurrentPlan = () => {
  const [plan, setPlan] = useState(localStorage.getItem('ielts_user_membership_precise') || 'free');

  useEffect(() => {
    const syncPlan = () => {
      setPlan(localStorage.getItem('ielts_user_membership_precise') || 'free');
    };
    window.addEventListener('ielts_profile_update', syncPlan);
    return () => window.removeEventListener('ielts_profile_update', syncPlan);
  }, []);

  return plan;
};

export const updateBackendStats = async (email, name, statsUpdates) => {
  try {
    const response = await fetch(`${API_BASE}/api/users/update`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        name,
        stats: statsUpdates
      })
    });
    
    if (!response.ok) {
      console.error('Failed to update backend stats');
    }
  } catch (error) {
    console.error('Error updating backend stats:', error);
  }
};
