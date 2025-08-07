// client/src/hooks/use-near-wallet.tsx
import { useState, useEffect, useCallback, createContext, useContext, ReactNode } from "react";
// Импортируем только NearConnector. WalletSelectorUI больше не нужен напрямую.
import { WalletSelector } from "@/lib/near-connect"; // WalletSelector теперь NearConnector
import { ActivityLogEntry } from "@/types/near-wallet";
import { useToast } from "@/hooks/use-toast";

// Определяем тип для контекста
interface NearWalletContextType {
  isConnected: boolean;
  isConnecting: boolean;
  accountId: string | null;
  walletName: string;
  network: "mainnet" | "testnet";
  activityLog: ActivityLogEntry[];
  selector: any | null; // Можно уточнить тип, если будет доступен тип NearConnector
  // modal: any | null; // Убираем, так как UI теперь часть NearConnector
  connectWallet: () => Promise<void>;
  disconnectWallet: () => Promise<void>;
  signAndSendTransaction: (params: any) => Promise<any>;
  addActivityLog: (message: string, type?: "info" | "success" | "error" | "warning") => void;
  setNetwork: (network: "mainnet" | "testnet") => void;
}

// Создаем контекст
const NearWalletContext = createContext<NearWalletContextType | undefined>(undefined);

// Провайдер
export function NearWalletProvider({ children }: { children: ReactNode }) {
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [walletName, setWalletName] = useState("Unknown Wallet");
  const [network, setNetwork] = useState<"mainnet" | "testnet">("mainnet");
  const [activityLog, setActivityLog] = useState<ActivityLogEntry[]>([]);
  const [selector, setSelector] = useState<any | null>(null); // NearConnector instance
  // const [modal, setModal] = useState<any | null>(null); // Убираем
  const { toast } = useToast();

  // Функция для добавления записей в лог активности
  const addActivityLog = useCallback((message: string, type: "info" | "success" | "error" | "warning" = "info") => {
    const timestamp = new Date().toLocaleTimeString();
    setActivityLog(prev => [{ message, type, timestamp }, ...prev.slice(0, 19)]);
  }, []);

  // Функция для очистки сессии
  const clearSession = useCallback(() => {
    localStorage.removeItem("nearConnectSession");
    setIsConnected(false);
    setAccountId(null);
    setWalletName("Unknown Wallet");
  }, []);

  // Функция для обновления состояния подключения
  const updateConnectedState = useCallback(async (connectorInstance: any) => {
    try {
      const walletInstance = await connectorInstance.wallet();
      const accounts = await walletInstance.getAccounts();
      if (accounts && accounts.length > 0) {
        setIsConnected(true);
        setAccountId(accounts[0].accountId);
        // wallet.id доступен в новой версии?
        setWalletName((walletInstance as any).id || "Unknown Wallet");
        addActivityLog(`Wallet connected: ${accounts[0].accountId}`, "success");
        return true;
      } else {
        clearSession();
        addActivityLog("No accounts found in wallet", "warning");
        return false;
      }
    } catch (err) {
      console.error("Error updating connected state:", err);
      clearSession();
      addActivityLog(`Failed to update connection state: ${err instanceof Error ? err.message : "Unknown error"}`, "error");
      return false;
    }
  }, [addActivityLog, clearSession]);

  // Инициализация NearConnector
  useEffect(() => {
    const initNearWallet = async () => {
      try {
        addActivityLog("Initializing NEAR wallet...", "info");

        if (typeof window === "undefined") {
          console.warn("use-near-wallet: window is undefined, skipping initialization.");
          return;
        }

        // Создаем экземпляр NearConnector (ранее WalletSelector)
        // Убедитесь, что WalletSelector в near-connect.ts это NearConnector
        const connectorInstance = new WalletSelector({
          network: network,
          // logger: console, // Можно добавить для дебага
        });

        setSelector(connectorInstance);

        // Пытаемся восстановить состояние подключения
        await updateConnectedState(connectorInstance);

        // Подписываемся на события
        connectorInstance.on("wallet:signIn", async (eventData: any) => {
          try {
            addActivityLog("Wallet sign-in successful", "success");
            await updateConnectedState(connectorInstance);

            const accounts = eventData.accounts;
            if (accounts && accounts.length > 0) {
              const sessionData = {
                accountId: accounts[0].accountId,
                // walletId: accounts[0].walletId || "unknown", // Проверьте, есть ли walletId
                network: network,
                timestamp: Date.now(),
              };
              localStorage.setItem("nearConnectSession", JSON.stringify(sessionData));
              toast({
                title: "Success",
                description: "Wallet connected successfully!",
              });
            }
          } catch (err) {
            console.error("Sign in event error:", err);
            addActivityLog(`Sign-in event error: ${err instanceof Error ? err.message : "Unknown error"}`, "error");
            toast({
              title: "Connection Failed",
              description: "Failed to complete wallet connection",
              variant: "destructive",
            });
          } finally {
            setIsConnecting(false);
          }
        });

        connectorInstance.on("wallet:signOut", async () => {
          addActivityLog("Wallet disconnected", "info");
          clearSession();
          setIsConnecting(false);
          toast({
            title: "Disconnected",
            description: "Wallet disconnected",
          });
        });

        addActivityLog("NEAR wallet initialized successfully", "success");
      } catch (err) {
        console.error("Initialization error:", err);
        addActivityLog(`Initialization failed: ${err instanceof Error ? err.message : "Unknown error"}`, "error");
        toast({
          title: "Initialization Failed",
          description: "Failed to initialize NEAR wallet",
          variant: "destructive",
        });
      }
    };

    initNearWallet();

    // Cleanup function (если необходимо)
    return () => {
      // Отписка от событий, если NearConnector предоставляет такой метод
      // selector?.off?.("wallet:signIn", ...);
      // selector?.off?.("wallet:signOut", ...);
    };
  }, [network, addActivityLog, clearSession, updateConnectedState, toast]);

  // Функция для подключения кошелька
  const connectWallet = useCallback(async () => {
    try {
      if (!selector) {
        toast({
          title: "Error",
          description: "Wallet selector not initialized",
          variant: "destructive",
        });
        return;
      }
      setIsConnecting(true);
      addActivityLog('Opening wallet selector...', 'info');

      // В новой версии UI может открываться через метод NearConnector
      // Проверьте документацию, может быть метод openModal или аналогичный
      // Например:
      // await selector.show(); // Или selector.open(); или selector.modal.open();
      // ИЛИ, если UI интегрирован, просто вызываем wallet() и он сам откроет выбор
      // Пока используем wallet(), что должно вызвать выбор кошелька
      await selector.wallet();

    } catch (error) {
      console.error('Connection error:', error);
      addActivityLog(`Connection error: ${error instanceof Error ? error.message : 'Unknown error'}`, 'error');
      toast({
        title: "Connection Failed",
        description: "Failed to open wallet selector",
        variant: "destructive",
      });
    } finally {
      // setIsConnecting(false); // Лучше установить в false в обработчике события signIn
      // setIsConnecting(false) перенесен в обработчик события
    }
  }, [selector, addActivityLog, toast]);

  // Функция для отключения кошелька
  const disconnectWallet = useCallback(async () => {
    if (!selector) {
      toast({
        title: "Error",
        description: "Wallet not connected",
        variant: "destructive",
      });
      return;
    }
    try {
      const walletInstance = await selector.wallet();
      await walletInstance.signOut();
      // Событие "wallet:signOut" должно сработать и обновить состояние
    } catch (error) {
      console.error("Disconnection error:", error);
      clearSession(); // Принудительно очищаем состояние, если signOut не сработал
      addActivityLog(`Disconnection error: ${error instanceof Error ? error.message : 'Unknown error'}`, 'error');
      toast({
        title: "Disconnection Failed",
        description: "Failed to disconnect wallet",
        variant: "destructive",
      });
    }
  }, [selector, clearSession, addActivityLog, toast]);

  // Функция для подписания и отправки транзакции
  const signAndSendTransaction = useCallback(async (params: any) => {
    if (!selector) {
      const errorMsg = "Wallet selector not initialized";
      console.error(errorMsg);
      addActivityLog(errorMsg, 'error');
      throw new Error(errorMsg);
    }
    try {
      addActivityLog(`Getting wallet instance for transaction to ${params.receiverId}`, 'info');
      const wallet = await selector.wallet();
      const accounts = await wallet.getAccounts();
      if (!accounts || accounts.length === 0) {
        const errorMsg = 'No accounts found in wallet';
        console.error(errorMsg);
        addActivityLog(errorMsg, 'error');
        throw new Error(errorMsg);
      }

      addActivityLog(`Sending transaction from ${accounts[0].accountId}`, 'info');
      // Выполняем транзакцию
      const result = await wallet.signAndSendTransaction(params);
      addActivityLog('Transaction completed successfully', 'success');
      return result;
    } catch (error: any) {
      console.error('Transaction error:', error);
      const errorMessage = error.message || error.toString() || 'Unknown transaction error';
      addActivityLog(`Transaction error: ${errorMessage}`, 'error');
      toast({
        title: "Transaction Failed",
        description: `Error: ${errorMessage}`,
        variant: "destructive",
      });
      throw error;
    }
  }, [selector, addActivityLog, toast]);


  // Значения контекста
  const contextValue: NearWalletContextType = {
    isConnected,
    isConnecting,
    accountId,
    walletName,
    network,
    activityLog,
    selector,
    // modal, // Убираем
    connectWallet,
    disconnectWallet,
    signAndSendTransaction,
    addActivityLog,
    setNetwork,
  };

  return (
    <NearWalletContext.Provider value={contextValue}>
      {children}
    </NearWalletContext.Provider>
  );
}

// Хук для использования контекста
export function useNearWallet() {
  const context = useContext(NearWalletContext);
  if (context === undefined) {
    throw new Error("useNearWallet must be used within a NearWalletProvider");
  }
  return context;
}
