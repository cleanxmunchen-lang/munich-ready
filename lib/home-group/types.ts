export type Screen = {
  mode: 'welcome' | 'anonymous' | 'discussion' | 'qr';
  text?: string;
  category?: string;
};

export type Incoming = { id: string; created: string; text: string; discussed: boolean };
export type Dashboard = {
  screen: Screen;
  publishedId: string | null;
  history: number[];
  position: number;
  expires: string | null;
  inbox: Incoming[];
};
