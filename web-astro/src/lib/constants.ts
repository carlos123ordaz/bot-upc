export const CURSOS_DISPONIBLES = [
  'Taller de Proyecto 1',
  'Taller de Desempeño Profesional',
];

export const CARRERAS_DISPONIBLES = [
  'Ingeniería de Sistemas de Información',
  'Ingeniería de Software',
  'Ciencias de la Computación',
  'Ciberseguridad',
];

export const AUTHORIZED_EMAILS = [
  'gabitotaipe01@gmail.com',
  'ordazhoyos2001@gmail.com',
  'lilstoukz8@gmail.com',
];

export const FILE_UPLOAD_CONFIG = {
  maxFiles: 10,
  maxFileSizeBytes: 50 * 1024 * 1024,
  acceptedTypes: ['application/pdf'],
};

export function isAuthorizedTrainer(email: string | null | undefined): boolean {
  if (!email) return false;
  return AUTHORIZED_EMAILS.includes(email);
}
