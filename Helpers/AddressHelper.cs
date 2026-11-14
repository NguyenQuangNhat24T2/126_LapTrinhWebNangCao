using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using GrowViet.Models;

namespace GrowViet.Helpers
{
    public static class AddressHelper
    {
        public static readonly string[] DaNangDistricts = new[]
        {
            "Hải Châu", "Thanh Khê", "Sơn Trà", "Ngũ Hành Sơn", "Liên Chiểu", "Cẩm Lệ", "Hòa Vang"
        };

        public static string SanitizeStreet(string? street)
        {
            if (string.IsNullOrWhiteSpace(street)) return "";
            string s = street.Trim();
            s = Regex.Replace(s, @"\s+", " ");
            
            // Lặp lại việc gỡ bỏ Thành phố và Quận/Huyện nếu vô tình bị dính vào Street
            bool changed;
            do
            {
                changed = false;
                var prev = s;
                s = Regex.Replace(s, @"(?i)(?:,\s*(?:TP\s*|Thành phố\s*)?Đà Nẵng\s*)+$", "");
                foreach (var dist in DaNangDistricts)
                {
                    s = Regex.Replace(s, $@"(?i)(?:,\s*(?:Quận\s*|Huyện\s*)?{Regex.Escape(dist)}\s*)+$", "");
                }
                s = Regex.Replace(s, @"^[\s,]+|[\s,]+$", "").Trim();
                if (s != prev) changed = true;
            } while (changed);

            return s;
        }

        public static string CleanPart(string? part)
        {
            if (string.IsNullOrWhiteSpace(part)) return "";
            var p = Regex.Replace(part.Trim(), @"^[\s,]+|[\s,]+$", "").Trim();
            return p;
        }

        public static string FormatCleanAddress(string? street, string? ward, string? district, string? city)
        {
            var rawList = new List<string>();
            if (!string.IsNullOrWhiteSpace(street)) rawList.AddRange(street.Split(new[] { ',' }, StringSplitOptions.RemoveEmptyEntries));
            if (!string.IsNullOrWhiteSpace(ward)) rawList.AddRange(ward.Split(new[] { ',' }, StringSplitOptions.RemoveEmptyEntries));
            if (!string.IsNullOrWhiteSpace(district)) rawList.AddRange(district.Split(new[] { ',' }, StringSplitOptions.RemoveEmptyEntries));
            if (!string.IsNullOrWhiteSpace(city)) rawList.AddRange(city.Split(new[] { ',' }, StringSplitOptions.RemoveEmptyEntries));
            else rawList.Add("Đà Nẵng");

            var uniqueParts = new List<string>();
            foreach (var part in rawList)
            {
                var clean = part.Trim();
                if (string.IsNullOrWhiteSpace(clean)) continue;
                if (!uniqueParts.Any(u => string.Equals(u, clean, StringComparison.OrdinalIgnoreCase)))
                {
                    uniqueParts.Add(clean);
                }
            }

            var fullAddress = string.Join(", ", uniqueParts);
            return string.IsNullOrWhiteSpace(fullAddress) ? "Đà Nẵng" : fullAddress;
        }

        public static string FormatCleanAddress(Address? address)
        {
            if (address == null) return "Tại nhà hàng NutriBite";
            return FormatCleanAddress(address.Street, address.Ward, address.District, address.City);
        }

        public static void ParseAddress(string? fullAddress, out string street, out string ward, out string district, out string city)
        {
            city = "Đà Nẵng";
            district = "";
            ward = "";
            street = "";

            if (string.IsNullOrWhiteSpace(fullAddress)) return;

            var raw = fullAddress.Trim();
            var tokens = raw.Split(new[] { ',' }, StringSplitOptions.RemoveEmptyEntries)
                            .Select(t => t.Trim())
                            .Where(t => !string.IsNullOrWhiteSpace(t))
                            .ToList();

            if (tokens.Count == 0) return;

            // Kiểm tra token cuối cùng nếu là Đà Nẵng
            if (tokens.Count > 1 && tokens.Last().IndexOf("Đà Nẵng", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                city = "Đà Nẵng";
                tokens.RemoveAt(tokens.Count - 1);
            }

            // Kiểm tra token tiếp theo nếu là Quận
            if (tokens.Count > 1)
            {
                var last = tokens.Last();
                var matchedDist = DaNangDistricts.FirstOrDefault(d => last.IndexOf(d, StringComparison.OrdinalIgnoreCase) >= 0);
                if (matchedDist != null)
                {
                    district = matchedDist;
                    tokens.RemoveAt(tokens.Count - 1);
                }
            }

            // Kiểm tra token tiếp theo nếu là Phường
            if (tokens.Count > 1)
            {
                ward = tokens.Last();
                ward = Regex.Replace(ward, @"^(?i)(Phường|Xã)\s*", "").Trim();
                tokens.RemoveAt(tokens.Count - 1);
            }

            street = string.Join(", ", tokens).Trim();
            street = SanitizeStreet(street);
        }
    }
}

