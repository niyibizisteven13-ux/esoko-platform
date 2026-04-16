import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

interface ReceiptData {
  transactionId: string;
  date: string;
  customerName: string;
  traderName: string;
  traderTin: string;
  traderAppNumber: string;
  productName: string;
  productCode: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  paymentMethod: string;
  vatAmount: number;
}

export const generateReceipt = (data: ReceiptData) => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a6', // Compact receipt size
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 10;

  // Header
  doc.setFontSize(18);
  doc.setTextColor(234, 88, 12); // Orange-600
  doc.text('ESOKO WALLET', pageWidth / 2, 15, { align: 'center' });
  
  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text('Official E-Receipt', pageWidth / 2, 22, { align: 'center' });

  // Divider
  doc.setDrawColor(200);
  doc.line(margin, 26, pageWidth - margin, 26);

  // Transaction Info
  doc.setFontSize(8);
  doc.setTextColor(0);
  doc.text(`Receipt #: ${data.transactionId}`, margin, 32);
  doc.text(`Date: ${data.date}`, margin, 36);
  doc.text(`Payment: ${(data.paymentMethod || 'N/A').toUpperCase()}`, margin, 40);

  // Trader Info
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('TRADER:', margin, 48);
  doc.setFont('helvetica', 'normal');
  doc.text(data.traderName, margin + 15, 48);
  doc.text(`TIN: ${data.traderTin}`, margin, 53);
  if (data.traderAppNumber) {
    doc.text(`App #: ${data.traderAppNumber}`, margin, 58);
  }

  // Customer Info
  doc.setFont('helvetica', 'bold');
  doc.text('CUSTOMER:', margin, 66);
  doc.setFont('helvetica', 'normal');
  doc.text(data.customerName, margin + 20, 66);

  // Table
  autoTable(doc, {
    startY: 72,
    head: [['Item', 'Qty', 'Price', 'Total']],
    body: [
      [
        data.productCode ? `${data.productName}\n(${data.productCode})` : data.productName,
        data.quantity.toString(),
        `RWF ${(data.unitPrice || (data.totalAmount / data.quantity)).toLocaleString()}`,
        `RWF ${data.totalAmount.toLocaleString()}`
      ]
    ],
    theme: 'striped',
    headStyles: { fillColor: [234, 88, 12] }, // Orange-600
    styles: { fontSize: 8, cellPadding: 2 },
    margin: { left: margin, right: margin },
  });

  // Totals
  const finalY = (doc as any).lastAutoTable.finalY + 10;
  
  doc.setFontSize(8);
  doc.text('VAT (18%):', pageWidth - margin - 35, finalY);
  doc.text(`RWF ${data.vatAmount.toLocaleString()}`, pageWidth - margin, finalY, { align: 'right' });

  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('TOTAL:', pageWidth - margin - 35, finalY + 7);
  doc.text(`RWF ${data.totalAmount.toLocaleString()}`, pageWidth - margin, finalY + 7, { align: 'right' });

  // Footer
  doc.setFontSize(8);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(150);
  doc.text('Thank you for using ESOKO Wallet!', pageWidth / 2, pageWidth * 1.4 - 5, { align: 'center' });
  doc.text('Verified Digital Transaction', pageWidth / 2, pageWidth * 1.4, { align: 'center' });

  // Save the PDF
  doc.save(`ESOKO_Receipt_${data.transactionId}.pdf`);
};

// Compatibility wrapper for TraderPurchases.tsx
export const generateReceiptPDF = (data: any) => {
  generateReceipt({
    transactionId: data.id,
    date: data.timestamp ? new Date(data.timestamp.seconds * 1000).toLocaleString() : new Date().toLocaleString(),
    customerName: data.customerName,
    traderName: data.traderName,
    traderTin: data.traderTin,
    traderAppNumber: '',
    productName: data.productName,
    productCode: '',
    quantity: data.quantity,
    unitPrice: data.amount / data.quantity,
    totalAmount: data.amount,
    paymentMethod: data.paymentMethod,
    vatAmount: data.vat
  });
};
