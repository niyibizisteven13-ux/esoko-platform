import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import { formatCurrency } from './utils';

interface ReceiptData {
  transactionId: string;
  date: string;
  amount: number;
  type: string;
  method: string;
  status: string;
  senderName?: string;
  recipientName?: string;
  productName?: string;
  quantity?: number;
  businessName?: string;
  tin?: string;
}

export const generateReceipt = (data: ReceiptData) => {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header
  doc.setFontSize(22);
  doc.setTextColor(234, 88, 12); // Orange-600
  doc.text('ESOKO WALLET', pageWidth / 2, 20, { align: 'center' });
  
  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text('Official Digital Receipt', pageWidth / 2, 28, { align: 'center' });

  // Divider
  doc.setDrawColor(230);
  doc.line(20, 35, pageWidth - 20, 35);

  // Transaction Info
  doc.setFontSize(12);
  doc.setTextColor(0);
  doc.setFont('helvetica', 'bold');
  doc.text('Transaction Details', 20, 45);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const details = [
    ['Receipt ID:', data.transactionId],
    ['Date:', data.date],
    ['Type:', data.type.toUpperCase()],
    ['Method:', data.method.replace('_', ' ').toUpperCase()],
    ['Status:', data.status.toUpperCase()],
  ];

  (doc as any).autoTable({
    startY: 50,
    head: [],
    body: details,
    theme: 'plain',
    styles: { fontSize: 10, cellPadding: 2 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 40 } }
  });

  const finalY = (doc as any).lastAutoTable.finalY + 10;

  // Parties involved
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Parties', 20, finalY);

  const parties = [];
  if (data.businessName) parties.push(['Merchant:', data.businessName]);
  if (data.tin) parties.push(['TIN:', data.tin]);
  if (data.senderName) parties.push(['From:', data.senderName]);
  if (data.recipientName) parties.push(['To:', data.recipientName]);

  (doc as any).autoTable({
    startY: finalY + 5,
    head: [],
    body: parties,
    theme: 'plain',
    styles: { fontSize: 10, cellPadding: 2 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 40 } }
  });

  const finalY2 = (doc as any).lastAutoTable.finalY + 10;

  // Amount
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('Total Amount:', 20, finalY2);
  doc.setTextColor(234, 88, 12);
  doc.text(`RWF ${formatCurrency(data.amount)}`, pageWidth - 20, finalY2, { align: 'right' });

  // Footer
  doc.setFontSize(8);
  doc.setTextColor(150);
  doc.text('Thank you for using ESOKO Wallet.', pageWidth / 2, pageWidth > 250 ? 280 : 270, { align: 'center' });
  doc.text('This is a computer-generated receipt and does not require a signature.', pageWidth / 2, pageWidth > 250 ? 285 : 275, { align: 'center' });

  doc.save(`ESOKO_Receipt_${data.transactionId}.pdf`);
};

export const generateAccountingReport = (title: string, headers: string[], body: any[][], traderName: string) => {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header
  doc.setFontSize(22);
  doc.setTextColor(234, 88, 12); // Orange-600
  doc.text('ESOKO WALLET', pageWidth / 2, 20, { align: 'center' });
  
  doc.setFontSize(14);
  doc.setTextColor(0);
  doc.text(title.toUpperCase(), pageWidth / 2, 30, { align: 'center' });

  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(`Merchant: ${traderName}`, 20, 40);
  doc.text(`Generated on: ${new Date().toLocaleString()}`, 20, 45);

  // Table
  (doc as any).autoTable({
    startY: 55,
    head: [headers],
    body: body,
    theme: 'striped',
    headStyles: { fillStyle: 'F', fillColor: [15, 23, 42], textColor: [255, 255, 255] },
    styles: { fontSize: 8 },
  });

  doc.save(`ESOKO_${title.replace(' ', '_')}_${new Date().getTime()}.pdf`);
};
