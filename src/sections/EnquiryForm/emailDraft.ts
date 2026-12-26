import { enquiryEmail, enquiryTimings, enquiryTypes } from '../../content/contact'

export function createEmailDraft(form: FormData) {
  const value = (field: string) => String(form.get(field) ?? '').trim()
  const category = enquiryTypes.find(([key]) => key === value('interest'))?.[1] ?? 'General enquiry'
  const timing = enquiryTimings.find(([key]) => key === value('timing'))?.[1] ?? 'Not specified'
  const subject = 'The Edge Academy enquiry: ' + category
  const body = [
    'Name: ' + value('name'),
    'Role: ' + value('role'),
    'Organisation: ' + (value('organisation') || 'Not provided'),
    'Contact email: ' + value('email'),
    'Phone: ' + (value('phone') || 'Not provided'),
    'Interest: ' + category,
    'Preferred timing: ' + timing,
    '',
    'Enquiry:',
    value('need'),
  ].join('\r\n')

  return {
    url:
      'mailto:' +
      enquiryEmail +
      '?subject=' +
      encodeURIComponent(subject) +
      '&body=' +
      encodeURIComponent(body),
    text: 'To: ' + enquiryEmail + '\r\nSubject: ' + subject + '\r\n\r\n' + body,
  }
}
