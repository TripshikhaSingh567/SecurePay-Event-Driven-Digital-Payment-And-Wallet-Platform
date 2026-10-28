package com.securepay.common.money;

import java.math.BigDecimal;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.util.Locale;

public final class MoneyFormatter {

    private MoneyFormatter() {
    }

    /**
     * Formats integer minor units (paise) into standard Indian Rupee string (e.g. ₹1,250.00).
     *
     * @param minorUnits paise amount
     * @return formatted INR currency string
     */
    public static String formatINR(long minorUnits) {
        BigDecimal rupees = BigDecimal.valueOf(minorUnits).divide(BigDecimal.valueOf(100));
        DecimalFormatSymbols symbols = new DecimalFormatSymbols(new Locale("en", "IN"));
        symbols.setCurrencySymbol("₹");
        DecimalFormat formatter = new DecimalFormat("₹#,##,##0.00", symbols);
        return formatter.format(rupees);
    }
}
