export enum ContactType {
    EMAIL = "EMAIL",
    PHONE = "PHONE",
    MOBILE = "MOBILE",
    WEBSITE = "WEBSITE",
    FACEBOOK = "FACEBOOK",
    INSTAGRAM = "INSTAGRAM",
    LINKEDIN = "LINKEDIN",
    WHATSAPP = "WHATSAPP",
    OTHER = "OTHER",
}

export interface Contact {
    id: number;
    type: ContactType;
    value: string;
    label?: string | null;
    information?: string | null;
    personId?: number | null;
    companyId?: number | null;
    createdAt: string;
    updatedAt: string;
}

/** Vínculo de un contacto con una persona o empresa, como lo incluye el detalle de persona. */
export interface ContactLink {
    id: number;
    contactId: number;
    personId?: number | null;
    companyId?: number | null;
    contact: Pick<Contact, "id" | "type" | "value" | "label" | "information">;
}

export interface CreateContactDto {
    type: ContactType;
    value: string;
    label?: string;
    information?: string;
    personId?: number;
    companyId?: number;
}

export interface UpdateContactDto extends Partial<CreateContactDto> { }
