package com.invoicemanager.pdf;

import com.invoicemanager.entity.Customer;
import com.invoicemanager.entity.Invoice;
import com.invoicemanager.entity.InvoiceItem;
import com.lowagie.text.Document;
import com.lowagie.text.DocumentException;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.FontFactory;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.Rectangle;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/**
 * Draws an A4 invoice with OpenPDF.
 * The built-in PDF fonts have no rupee symbol, so amounts are printed as "Rs. 1,180.00".
 */
@Component
public class InvoicePdfGenerator {

    private static final Color BRAND = new Color(0x46, 0x35, 0xB1);
    private static final Color LIGHT = new Color(0xF3, 0xF0, 0xFF);
    private static final Color GREY = new Color(0x55, 0x55, 0x55);
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd MMM yyyy", Locale.ENGLISH);

    private static final Font TITLE = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 22, BRAND);
    private static final Font BIG = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 14, Color.BLACK);
    private static final Font BOLD = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 10, Color.BLACK);
    private static final Font NORMAL = FontFactory.getFont(FontFactory.HELVETICA, 10, Color.BLACK);
    private static final Font SMALL = FontFactory.getFont(FontFactory.HELVETICA, 9, GREY);
    private static final Font HEADER = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 10, Color.WHITE);

    private final String businessName;
    private final String businessAddress;
    private final String businessGstin;
    private final String businessEmail;
    private final String businessPhone;

    public InvoicePdfGenerator(@Value("${app.business.name}") String businessName,
                               @Value("${app.business.address}") String businessAddress,
                               @Value("${app.business.gstin}") String businessGstin,
                               @Value("${app.business.email}") String businessEmail,
                               @Value("${app.business.phone}") String businessPhone) {
        this.businessName = businessName;
        this.businessAddress = businessAddress;
        this.businessGstin = businessGstin;
        this.businessEmail = businessEmail;
        this.businessPhone = businessPhone;
    }

    public byte[] generate(Invoice invoice) {
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Document document = new Document(PageSize.A4, 40, 40, 40, 40);
            PdfWriter.getInstance(document, out);
            document.open();

            document.add(buildHeader(invoice));
            document.add(spacer(16));
            document.add(buildParties(invoice));
            document.add(spacer(16));
            document.add(buildItemsTable(invoice));
            document.add(spacer(10));
            document.add(buildTotals(invoice));

            if (invoice.getNotes() != null) {
                document.add(spacer(14));
                document.add(new Paragraph("Notes", BOLD));
                document.add(new Paragraph(invoice.getNotes(), NORMAL));
            }

            document.add(spacer(24));
            Paragraph footer = new Paragraph("Thank you for your business. This is a computer-generated invoice.", SMALL);
            footer.setAlignment(Element.ALIGN_CENTER);
            document.add(footer);

            document.close();
            return out.toByteArray();
        } catch (IOException | DocumentException e) {
            throw new IllegalStateException("Could not generate the invoice PDF", e);
        }
    }

    // ---------------------------------------------------------------- sections

    private PdfPTable buildHeader(Invoice invoice) throws DocumentException {
        PdfPTable table = new PdfPTable(2);
        table.setWidthPercentage(100);
        table.setWidths(new float[]{3f, 2f});

        Phrase left = new Phrase();
        left.add(new com.lowagie.text.Chunk(businessName + "\n", BIG));
        left.add(new com.lowagie.text.Chunk(businessAddress + "\n", NORMAL));
        left.add(new com.lowagie.text.Chunk("GSTIN: " + businessGstin + "\n", NORMAL));
        left.add(new com.lowagie.text.Chunk(businessEmail + "  |  " + businessPhone, SMALL));
        table.addCell(plainCell(left, Element.ALIGN_LEFT));

        Phrase right = new Phrase();
        right.add(new com.lowagie.text.Chunk("TAX INVOICE\n", TITLE));
        right.add(new com.lowagie.text.Chunk(invoice.getInvoiceNumber(), BIG));
        table.addCell(plainCell(right, Element.ALIGN_RIGHT));
        return table;
    }

    private PdfPTable buildParties(Invoice invoice) throws DocumentException {
        Customer customer = invoice.getCustomer();

        PdfPTable table = new PdfPTable(2);
        table.setWidthPercentage(100);
        table.setWidths(new float[]{3f, 2f});

        Phrase billTo = new Phrase();
        billTo.add(new com.lowagie.text.Chunk("BILL TO\n", SMALL));
        billTo.add(new com.lowagie.text.Chunk(customer.getName() + "\n", BOLD));
        if (customer.getAddress() != null) {
            billTo.add(new com.lowagie.text.Chunk(customer.getAddress() + "\n", NORMAL));
        }
        if (customer.getGstin() != null) {
            billTo.add(new com.lowagie.text.Chunk("GSTIN: " + customer.getGstin() + "\n", NORMAL));
        }
        if (customer.getEmail() != null) {
            billTo.add(new com.lowagie.text.Chunk(customer.getEmail() + "\n", NORMAL));
        }
        if (customer.getPhone() != null) {
            billTo.add(new com.lowagie.text.Chunk(customer.getPhone(), NORMAL));
        }
        PdfPCell billToCell = plainCell(billTo, Element.ALIGN_LEFT);
        billToCell.setBackgroundColor(LIGHT);
        billToCell.setPadding(10);
        table.addCell(billToCell);

        Phrase details = new Phrase();
        details.add(new com.lowagie.text.Chunk("Issue date:  ", SMALL));
        details.add(new com.lowagie.text.Chunk(invoice.getIssueDate().format(DATE) + "\n", BOLD));
        details.add(new com.lowagie.text.Chunk("Due date:  ", SMALL));
        details.add(new com.lowagie.text.Chunk(invoice.getDueDate().format(DATE) + "\n", BOLD));
        details.add(new com.lowagie.text.Chunk("Status:  ", SMALL));
        details.add(new com.lowagie.text.Chunk(invoice.getStatus().name().replace('_', ' '), BOLD));
        PdfPCell detailsCell = plainCell(details, Element.ALIGN_RIGHT);
        detailsCell.setPadding(10);
        table.addCell(detailsCell);
        return table;
    }

    private PdfPTable buildItemsTable(Invoice invoice) throws DocumentException {
        PdfPTable table = new PdfPTable(7);
        table.setWidthPercentage(100);
        table.setWidths(new float[]{0.6f, 4f, 1f, 1.9f, 1.2f, 1.7f, 2f});
        table.setHeaderRows(1);

        String[] headers = {"#", "Description", "Qty", "Unit price", "Tax %", "Tax", "Amount"};
        for (int i = 0; i < headers.length; i++) {
            PdfPCell cell = new PdfPCell(new Phrase(headers[i], HEADER));
            cell.setBackgroundColor(BRAND);
            cell.setBorder(Rectangle.NO_BORDER);
            cell.setPadding(6);
            cell.setHorizontalAlignment(i <= 1 ? Element.ALIGN_LEFT : Element.ALIGN_RIGHT);
            table.addCell(cell);
        }

        int row = 1;
        for (InvoiceItem item : invoice.getItems()) {
            table.addCell(bodyCell(String.valueOf(row++), Element.ALIGN_LEFT));
            table.addCell(bodyCell(item.getDescription(), Element.ALIGN_LEFT));
            table.addCell(bodyCell(String.valueOf(item.getQuantity()), Element.ALIGN_RIGHT));
            table.addCell(bodyCell(money(item.getUnitPrice()), Element.ALIGN_RIGHT));
            table.addCell(bodyCell(item.getTaxRate().stripTrailingZeros().toPlainString() + "%", Element.ALIGN_RIGHT));
            table.addCell(bodyCell(money(item.getLineTax()), Element.ALIGN_RIGHT));
            table.addCell(bodyCell(money(item.getLineTotal()), Element.ALIGN_RIGHT));
        }
        return table;
    }

    private PdfPTable buildTotals(Invoice invoice) throws DocumentException {
        PdfPTable table = new PdfPTable(2);
        table.setWidthPercentage(48);
        table.setHorizontalAlignment(Element.ALIGN_RIGHT);
        table.setWidths(new float[]{2f, 2f});

        addTotalRow(table, "Subtotal", money(invoice.getSubtotal()), NORMAL);
        addTotalRow(table, "Tax (GST)", money(invoice.getTaxTotal()), NORMAL);
        addTotalRow(table, "Total", money(invoice.getTotalAmount()), BOLD);
        addTotalRow(table, "Paid", money(invoice.getPaidAmount()), NORMAL);

        PdfPCell label = new PdfPCell(new Phrase("Balance due", HEADER));
        label.setBackgroundColor(BRAND);
        label.setBorder(Rectangle.NO_BORDER);
        label.setPadding(6);
        table.addCell(label);

        PdfPCell value = new PdfPCell(new Phrase(money(invoice.getBalanceAmount()), HEADER));
        value.setBackgroundColor(BRAND);
        value.setBorder(Rectangle.NO_BORDER);
        value.setPadding(6);
        value.setHorizontalAlignment(Element.ALIGN_RIGHT);
        table.addCell(value);
        return table;
    }

    // ----------------------------------------------------------------- helpers

    private void addTotalRow(PdfPTable table, String label, String value, Font font) {
        table.addCell(bodyCell(label, Element.ALIGN_LEFT, font));
        table.addCell(bodyCell(value, Element.ALIGN_RIGHT, font));
    }

    private PdfPCell plainCell(Phrase phrase, int alignment) {
        PdfPCell cell = new PdfPCell(phrase);
        cell.setBorder(Rectangle.NO_BORDER);
        cell.setHorizontalAlignment(alignment);
        cell.setLeading(0f, 1.25f);
        return cell;
    }

    private PdfPCell bodyCell(String text, int alignment) {
        return bodyCell(text, alignment, NORMAL);
    }

    private PdfPCell bodyCell(String text, int alignment, Font font) {
        PdfPCell cell = new PdfPCell(new Phrase(text, font));
        cell.setBorder(Rectangle.BOTTOM);
        cell.setBorderColor(new Color(0xDD, 0xDD, 0xDD));
        cell.setPadding(6);
        cell.setHorizontalAlignment(alignment);
        return cell;
    }

    private Paragraph spacer(float height) {
        Paragraph p = new Paragraph(" ");
        p.setLeading(height);
        return p;
    }

    private String money(BigDecimal value) {
        return String.format(Locale.ENGLISH, "Rs. %,.2f", value);
    }
}
