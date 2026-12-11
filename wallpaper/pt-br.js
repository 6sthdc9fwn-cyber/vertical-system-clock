const MEDIA_EN = {
  download: '↓ Download', upload: '↑ Upload', lyrics: 'Lyrics', previous: 'Previous track', next: 'Next track',
  play: 'Play', pause: 'Pause', seek: 'Playback position', controls: 'Playback controls', open_app: 'Open source app',
  media_unavailable: 'Start the local media helper', media_pairing: 'Enter the media helper pairing code', media_failed: 'The player did not accept the command',
  lyric_idle: 'Play a track to see its lyrics', lyric_loading: 'Looking up lyrics…', lyric_missing: 'Lyrics unavailable',
  lyric_instrumental: 'Instrumental track', lyric_error: 'Could not load lyrics', lyric_unsynced: 'Unsynced',
  lyric_video: 'Video captions unavailable on the wallpaper', latency: 'Latency', ping_pending: 'Measuring…', ping_helper: 'Start the local helper',
  ping_invalid: 'Invalid destination',
  lyric_scroll_up: 'Scroll lyrics up', lyric_scroll_down: 'Scroll lyrics down'
};

const MEDIA_IT = {
  download: '↓ Download', upload: '↑ Upload', lyrics: 'Testo', previous: 'Brano precedente', next: 'Brano successivo',
  play: 'Riproduci', pause: 'Pausa', seek: 'Posizione di riproduzione', controls: 'Controlli di riproduzione', open_app: 'Apri app di origine',
  media_unavailable: 'Avvia il programma ausiliario per la musica', media_pairing: 'Inserisci il codice di abbinamento', media_failed: 'Il lettore non ha accettato il comando',
  lyric_idle: 'Riproduci un brano per vedere il testo', lyric_loading: 'Ricerca del testo…', lyric_missing: 'Testo non disponibile',
  lyric_instrumental: 'Brano strumentale', lyric_error: 'Impossibile caricare il testo', lyric_unsynced: 'Non sincronizzato',
  lyric_video: 'Sottotitoli del video non disponibili sullo sfondo', latency: 'Latenza', ping_pending: 'Misurazione…', ping_helper: 'Avvia il programma ausiliario',
  ping_invalid: 'Destinazione non valida',
  lyric_scroll_up: 'Scorri testo verso l’alto', lyric_scroll_down: 'Scorri testo verso il basso'
};

const PT_BR = {
  locale: 'pt-BR',
  night: 'Boa noite', morning: 'Bom dia', afternoon: 'Boa tarde', evening: 'Boa noite',
  week: 'Semana', day: 'Dia', days_short: 'd',
  w_greet: 'Saudação', w_analog: 'Relógio analógico', w_clock: 'Relógio', w_date: 'Data',
  w_datesub: 'Semana e dia do ano', w_offline: 'Aviso', w_music: 'Música', w_top: 'Processos',
  offline: 'Dados do sistema indisponíveis. Instale o <b>auxiliar de monitoramento</b> pelo link na descrição do wallpaper.',
  weather: 'Clima', loading: 'Carregando…', now_playing: 'Tocando agora', performance: 'Desempenho',
  sensors: 'Sensores', hw_missing: 'Abra o <b>LibreHardwareMonitor</b> para ver temperaturas, ventoinhas e frequências.',
  vram: 'Memória de vídeo', disks: 'Unidades', network: 'Rede', top: 'Processos com maior consumo', system: 'Sistema',
  computer: 'Computador', os: 'Sistema operacional', cpu_name: 'Processador', gpu_name: 'Placa de vídeo',
  resolution: 'Resolução', uptime: 'Tempo ligado',
  edit_help: 'Arraste os widgets para mover · Use <b>− +</b> para redimensionar · Clique duas vezes para restaurar a posição',
  selected: 'Selecionado:', none: 'nenhum', reset_one: 'Restaurar posição', reset_all: 'Restaurar tudo',
  threads: 'threads', free: 'livres', read: 'L', write: 'G', unreachable: 'sem resposta',
  no_track: 'Nenhuma faixa tocando', playing: 'Tocando', paused: 'Em pausa', only_we: 'Disponível no Wallpaper Engine',
  hotspot: 'Ponto quente da GPU', gpu_mem: 'Memória da GPU', cpu_power: 'Potência da CPU', gpu_power: 'Potência da GPU',
  fan: 'Ventoinha', stopped: 'parada', wx_city: 'Informe sua cidade no painel do Wallpaper Engine, na seção Clima.',
  wx_notfound: 'Cidade “{0}” não encontrada.', wx_error: 'Clima indisponível. Nova tentativa em instantes.',
  feels: 'Sensação', humidity: 'Umidade', minmax: 'Mín. / Máx.', wind: 'Vento', sunrise: 'Nascer do sol', sunset: 'Pôr do sol',
  download: '↓ Download', upload: '↑ Upload', lyrics: 'Letra', previous: 'Faixa anterior', next: 'Próxima faixa',
  play: 'Reproduzir', pause: 'Pausar', seek: 'Posição da reprodução', controls: 'Controles de reprodução', open_app: 'Abrir app de origem',
  media_unavailable: 'Abra o auxiliar local de música', media_pairing: 'Informe o código de pareamento', media_failed: 'O player não aceitou o comando',
  lyric_idle: 'Toque uma faixa para ver a letra', lyric_loading: 'Buscando letra…', lyric_missing: 'Letra indisponível',
  lyric_instrumental: 'Faixa instrumental', lyric_error: 'Não foi possível carregar a letra', lyric_unsynced: 'Sem sincronização',
  lyric_video: 'Legendas do vídeo indisponíveis no wallpaper', latency: 'Latência', ping_pending: 'Medindo…', ping_helper: 'Abra o auxiliar local',
  ping_invalid: 'Destino inválido',
  lyric_scroll_up: 'Subir a letra', lyric_scroll_down: 'Descer a letra'
};

const PT_WEATHER = {
  0: 'Céu limpo', 1: 'Poucas nuvens', 2: 'Parcialmente nublado', 3: 'Nublado',
  45: 'Nevoeiro', 48: 'Nevoeiro com geada',
  51: 'Garoa fraca', 53: 'Garoa', 55: 'Garoa intensa', 56: 'Garoa congelante', 57: 'Garoa congelante intensa',
  61: 'Chuva fraca', 63: 'Chuva', 65: 'Chuva forte', 66: 'Chuva congelante', 67: 'Chuva congelante forte',
  71: 'Neve fraca', 73: 'Neve', 75: 'Neve forte', 77: 'Grãos de neve',
  80: 'Pancadas fracas', 81: 'Pancadas de chuva', 82: 'Pancadas fortes', 85: 'Pancadas de neve', 86: 'Pancadas fortes de neve',
  95: 'Trovoada', 96: 'Trovoada com granizo', 99: 'Trovoada com granizo forte'
};
