export type Jelo = {
  id: number;
  naziv: string;
  kategorija: string;
  cijena: number;
};

export type CommunicationMode = "sync" | "async";

export type NovoJelo = {
  naziv: string;
  kategorija: string;
  cijena: number;
};