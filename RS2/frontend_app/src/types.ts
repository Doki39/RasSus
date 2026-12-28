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

export type Narudzba = {
  id: number;
  ime_stola: string;
  stavke: StavkaNarudzbe[];
  ukupno: number;
  predano_kuhinji?: boolean;
};

export type Ticket = {
  id: number;
  narudzba_id: number;
  ime_stola: string;
  jelo_id: number;
  jelo_naziv: string;
  kolicina: number;
  status: "NOVO" | "U_PRIPREMI" | "GOTOVO";
};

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