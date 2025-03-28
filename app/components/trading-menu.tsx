import { useUserState } from '@/lib/state-context';

export function TradingMenu() {
  const { userState, setUserState } = useUserState();
  
  // Використовуйте userState.balance замість локального стану
  
  // При оновленні балансу:
  const updateBalance = (newBalance) => {
    setUserState(prev => ({
      ...prev,
      balance: newBalance
    }));
  };
  
  return (
    <div>
      <h2>Баланс: {userState.balance}</h2>
      {/* інші елементи інтерфейсу */}
    </div>
  );
} 