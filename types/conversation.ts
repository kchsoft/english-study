export type Conversation = {
  korean: string;
  english: string;
  phrases: { phrase: string; meaning: string }[];
};
export type SavedConversation = Conversation & { id: string };

export type ConversationPage = {
  items: SavedConversation[];
  next: string | null;
  total?: number;
};
