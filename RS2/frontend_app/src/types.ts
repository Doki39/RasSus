export type Jelo = {
  id: number;
  naziv: string;
  kategorija: string;
  cijena: number;
};

export type StavkaNarudzbe = {
  jeloId: number;
  naziv: string;
  kolicina: number;
  cijena: number;
  ukupno: number;
};

export type StatusKuhinje = "POSLANO" | "PREDANO" | "U_PRIPREMI" | "GOTOVO";

export type Narudzba = {
  id: number;
  ime_stola: string;
  stavke: StavkaNarudzbe[];
  ukupno: number;
  predano_kuhinji?: boolean;
  status_kuhinje?: StatusKuhinje;
};

export type TicketStavka = {
  jeloId: number;
  naziv: string;
  kolicina: number;
};

export type Ticket = {
  id: number;
  narudzba_id: number;
  ime_stola: string;
  stavke: TicketStavka[];
  status: "NOVO" | "U_PRIPREMI" | "GOTOVO";
};

export type CommunicationMode = "sync" | "async";

export type Health = {
  status: string;
  servis: string;
  komunikacija?: string;
  vrijeme: string;
};

export type Izvjestaj = {
  broj_jela: number;
  broj_narudzbi: number;
  ukupni_promet: number;
};