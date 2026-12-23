import { createContext, useContext } from 'react';
import { useChats } from '../lib/chat';

// One chat connection for the whole site: the Messages page, the count in the menu and the alerts all use it.
const ChatCtx = createContext(null);
export const useChat = () => useContext(ChatCtx);

export function ChatProvider({ user, children }) {
  return <ChatCtx.Provider value={useChats(user.id, true)}>{children}</ChatCtx.Provider>;
}
